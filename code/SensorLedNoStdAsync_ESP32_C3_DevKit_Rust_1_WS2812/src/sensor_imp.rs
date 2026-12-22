#![allow(unused_variables)]
use shtcx::PowerMode;

use super::{SensorInput, SensorOutput, SensorState};

/// Internal transition: update state after timeout.
pub fn delta_int(state: &mut SensorState) {
    state.temperature_prev = state
        .sensor
        .measure_temperature(PowerMode::NormalMode, &mut state.delay)
        .unwrap()
        .as_degrees_celsius();
    state.sigma = state.period;
}

/// External transition: react to external input.
pub fn delta_ext(state: &mut SensorState, input: &SensorInput, e: f64) {
	state.sigma -= e;
}

/// Output function: produce output based on current state.
pub fn lambda(state: &SensorState, output: &mut SensorOutput) {
    rtt_target::rprintln!("Measured temperature: {} °C", state.temperature_prev);
    output.o_tmp.add_value(state.temperature_prev).unwrap();
}
