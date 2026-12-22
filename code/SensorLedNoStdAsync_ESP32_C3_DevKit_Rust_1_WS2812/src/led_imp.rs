#![allow(unused_variables)]

use crate::hardware;

use super::{LedInput, LedOutput, LedState};

/// Internal transition: update state after timeout.
pub fn delta_int(state: &mut LedState) {
    state.sigma = f64::INFINITY;
}

/// External transition: react to external input.
pub fn delta_ext(state: &mut LedState, input: &LedInput, e: f64) {
    state.sigma = f64::INFINITY;
    if let Some(&temp) = input.i_tmp.get_values().last() {
        let (r, g, b) = if temp > 34.0 {
            rtt_target::rprintln!("LED RED (temp={} > 34°C)", temp);
            (255u8, 0u8, 0u8)
        } else {
            rtt_target::rprintln!("LED GREEN (temp={} <= 34°C)", temp);
            (0u8, 255u8, 0u8)
        };
        let data = hardware::ws2812_encode(r, g, b);
        if let Some(ch) = state.channel.take() {
            let tx = ch.transmit(&data).unwrap();
            state.channel = Some(tx.wait().unwrap());
        }
    }
}

/// Output function: produce output based on current state.
pub fn lambda(state: &LedState, output: &mut LedOutput) {
    // TODO: Implement lambda function
    // Produce output based on current state
    // Example: output.port_name.add_value(value).unwrap();
}
