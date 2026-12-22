#![allow(unused_variables)]

use super::{TransducerInput, TransducerOutput, TransducerState};

/// Updates the observed minimum and maximum with a set of values.
fn update_range(compare: (f64, f64), values: &[f64]) -> (f64, f64) {
    values
        .iter()
        .fold(compare, |(min_v, max_v), &x| (min_v.min(x), max_v.max(x)))
}

/// Internal transition: the transducer stays passive.
pub fn delta_int(state: &mut TransducerState) {
	state.sigma = f64::INFINITY;
}

/// External transition: stores the received samples and updates the ranges.
pub fn delta_ext(state: &mut TransducerState, input: &TransducerInput, e: f64) {
    state.sigma -= e;
    let mut s = state.history.borrow_mut();

    if let Some(q_error) = input.i_qerror.get_values().first().copied() {
        s.q_error_history.push(q_error);
        let values = [q_error.0.i, q_error.0.j, q_error.0.k];
        s.q_error_range = update_range(s.q_error_range, &values);
    }
    if let Some(w) = input.i_w.get_values().first().copied() {
        s.w_history.push(w);
        let values = [w.0.x, w.0.y, w.0.z];
        s.w_history_range = update_range(s.w_history_range, &values);
    }
    if let Some(rw_speeds) = input.i_rw_speeds.get_values().first().copied() {
        s.rw_speeds_history.push(rw_speeds);
        let values = [rw_speeds.0.x, rw_speeds.0.y, rw_speeds.0.z];
        s.rw_speeds_history_range = update_range(s.rw_speeds_history_range, &values);
    }
}

/// Output function: produces no events, acts only as a logging component.
pub fn lambda(state: &TransducerState, output: &mut TransducerOutput) {
}
