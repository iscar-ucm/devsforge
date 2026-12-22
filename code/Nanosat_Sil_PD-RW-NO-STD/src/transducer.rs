//! Transducer
//!
//! Records (does not control) the ADCS system variables: attitude error,
//! satellite angular velocity and reaction wheel speeds.

use crate::types::{Quaternion, Vec3};
use std::{cell::RefCell, rc::Rc};

/// Telemetry history shared between the model and the plotting code.
///
/// Lives outside the model state because `component!` takes ownership of the
/// atomic components, so the data must remain accessible
/// once the simulation has finished.
pub type SharedHistory = Rc<RefCell<TransducerHistory>>;

/// Creates a shared history with the given range expansion margin.
pub fn new_shared_history(range_margin: f64) -> SharedHistory {
    Rc::new(RefCell::new(TransducerHistory::new(range_margin)))
}

/// Samples accumulated during the simulation and their observed ranges.
pub struct TransducerHistory {
    /// Attitude error history.
    pub q_error_history: Vec<Quaternion>,
    /// Angular velocity history.
    pub w_history: Vec<Vec3>,
    /// Wheel speeds history.
    pub rw_speeds_history: Vec<Vec3>,
    /// Observed attitude error range (min, max).
    pub q_error_range: (f64, f64),
    /// Angular velocity range (min, max).
    pub w_history_range: (f64, f64),
    /// Wheel speeds range (min, max).
    pub rw_speeds_history_range: (f64, f64),
    /// Additional margin for statistical analysis.
    pub range_margin: f64,
}

impl TransducerHistory {
    pub fn new(range_margin: f64) -> Self {
        Self {
            q_error_history: Vec::new(),
            w_history: Vec::new(),
            rw_speeds_history: Vec::new(),
            q_error_range: (f64::INFINITY, f64::NEG_INFINITY),
            w_history_range: (f64::INFINITY, f64::NEG_INFINITY),
            rw_speeds_history_range: (f64::INFINITY, f64::NEG_INFINITY),
            range_margin,
        }
    }

    /// Attitude error history.
    pub fn get_q_error_history(&self) -> &[Quaternion] {
        self.q_error_history.as_slice()
    }

    /// Angular velocity history.
    pub fn get_w_history(&self) -> &[Vec3] {
        self.w_history.as_slice()
    }

    /// Reaction wheel speeds history.
    pub fn get_rw_speeds_history(&self) -> &[Vec3] {
        self.rw_speeds_history.as_slice()
    }

    /// Expanded attitude error range.
    pub fn get_q_error_range_with_margin(&self) -> (f64, f64) {
        self.with_margin(self.q_error_range)
    }

    /// Expanded angular velocity range.
    pub fn get_w_history_range_with_margin(&self) -> (f64, f64) {
        self.with_margin(self.w_history_range)
    }

    /// Expanded wheel speeds range.
    pub fn get_rw_speeds_range_with_margin(&self) -> (f64, f64) {
        self.with_margin(self.rw_speeds_history_range)
    }

    fn with_margin(&self, range: (f64, f64)) -> (f64, f64) {
        let margin = (range.1 - range.0).abs() * self.range_margin;
        (range.0 - margin, range.1 + margin)
    }
}

#[path = "transducer_imp.rs"]
mod transducer_imp;

pub struct TransducerState {
    /// Time until the next activation.
    pub sigma: f64,
    /// Telemetry history shared with the plotter.
    pub history: SharedHistory,
}

impl TransducerState {
    pub fn new(history: SharedHistory) -> Self {
        Self {
            // The transducer is passive: it only reacts to external events
            sigma: f64::INFINITY,
            history,
        }
    }
}

xdevs::component!(
    ident = Transducer,
    input = {
        i_w<Vec3>,
        i_qerror<Quaternion>,
        i_rw_speeds<Vec3>,
    },
    state = TransducerState,
);

impl xdevs::Atomic for Transducer {
    fn delta_int(state: &mut Self::State) {
        transducer_imp::delta_int(state);
    }

    fn delta_ext(state: &mut Self::State, e: f64, x: &Self::Input) {
        transducer_imp::delta_ext(state, x, e);
    }

    fn lambda(state: &Self::State, output: &mut Self::Output) {
        transducer_imp::lambda(state, output);
    }

    fn ta(state: &Self::State) -> f64 {
        state.sigma
    }
}
