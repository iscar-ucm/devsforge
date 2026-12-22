//! Dpc
//!
//! Digital-to-Physical Converter (DPC): converts the torque into PWM, integrating it as a duty increment saturated to [pwm_min, pwm_max].

use crate::types::Vec3;

#[path = "dpc_imp.rs"]
mod dpc_imp;

pub struct DpcState {
    /// Time until the next internal event.
    pub sigma: f64,
    /// Control period.
    pub time: f64,
    /// Current PWM duty of each wheel [%].
    pub pwm: Vec3,
    /// Minimum safe duty [%].
    pub pwm_min: f64,
    /// Maximum safe duty [%].
    pub pwm_max: f64,
}

impl DpcState {
    pub fn new(time: f64, pwm0: f64, pwm_min: f64, pwm_max: f64) -> Self {
        Self {
            // Passive until a torque or a base duty arrives
            sigma: f64::INFINITY,
            time,
            pwm: Vec3::splat(pwm0).clamp(pwm_min, pwm_max),
            pwm_min,
            pwm_max,
        }
    }
}

xdevs::component!(
    ident = Dpc,
    input = {
        i_torque<Vec3>,
        i_pwm<Vec3>,
    },
    output = {
        o_pwm<Vec3>,
    },
    state = DpcState,
);

impl xdevs::Atomic for Dpc {
    fn delta_int(state: &mut Self::State) {
        dpc_imp::delta_int(state);
    }

    fn delta_ext(state: &mut Self::State, e: f64, x: &Self::Input) {
        dpc_imp::delta_ext(state, x, e);
    }

    fn lambda(state: &Self::State, output: &mut Self::Output) {
        dpc_imp::lambda(state, output);
    }

    fn ta(state: &Self::State) -> f64 {
        state.sigma
    }
}
