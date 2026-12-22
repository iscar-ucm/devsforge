#![allow(unused_variables)]
use super::{CcuInput, CcuOutput, CcuState};
use crate::types::FeedbackSource;

/// Internal transition: after forwarding the feedback, goes back to the idle state.
pub fn delta_int(state: &mut CcuState) {
    state.q = None;
    state.w = None;
    state.sigma = f64::INFINITY;
}

/// External transition: takes the attitude and angular velocity from the
/// selected source and ignores the other one.
pub fn delta_ext(state: &mut CcuState, input: &CcuInput, e: f64) {
    state.sigma -= e;

    let (q, w) = match state.source {
        FeedbackSource::Hardware => (
            input.i_q_hw.get_values().first().copied(),
            input.i_w_hw.get_values().first().copied(),
        ),
        FeedbackSource::Simulation => (
            input.i_q_sw.get_values().first().copied(),
            input.i_w_sw.get_values().first().copied(),
        ),
    };
    if q.is_some() {
        state.q = q;
    }
    if w.is_some() {
        state.w = w;
    }

    if state.q.is_some() && state.w.is_some() {
        state.sigma = state.time;
    }
}

/// Output function: delivers the selected feedback to the controller.
pub fn lambda(state: &CcuState, output: &mut CcuOutput) {
    if let (Some(q), Some(w)) = (state.q, state.w) {
        output.o_q.add_value(q).unwrap();
        output.o_w.add_value(w).unwrap();
    }
}
