#![allow(unused_variables)]
use super::{DpcInput, DpcOutput, DpcState};
use crate::types::Vec3;

/// Internal transition: after emitting the PWM, go back to the waiting state.
pub fn delta_int(state: &mut DpcState) {
    state.sigma = f64::INFINITY;
}

/// External transition: `i_pwm` sets the base duty and `i_torque` increments it;
/// the result is always clamped to `[pwm_min, pwm_max]`.
pub fn delta_ext(state: &mut DpcState, input: &DpcInput, e: f64) {
    state.sigma -= e;
    let mut changed = false;

    if let Some(&pwm) = input.i_pwm.get_values().first() {
        state.pwm = pwm.clamp(state.pwm_min, state.pwm_max);
        changed = true;
    }
    if let Some(&torque) = input.i_torque.get_values().first() {
        state.pwm = Vec3(state.pwm.0 + torque.0).clamp(state.pwm_min, state.pwm_max);
        changed = true;
    }

    if changed {
        state.sigma = state.time;
    }
}

/// Output function: emits the PWM duty of each wheel.
pub fn lambda(state: &DpcState, output: &mut DpcOutput) {
    output.o_pwm.add_value(state.pwm).unwrap();
}
