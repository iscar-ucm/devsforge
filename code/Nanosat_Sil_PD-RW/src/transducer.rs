use xdevs::modeling::{Atomic, Component, InPort, OutPort};
use crate::transducer_imp;
use crate::types::{Quaternion, Vec3};
use std::cell::RefCell;
use std::rc::Rc;

/// Telemetry history shared between the model and the plotting code.
pub type SharedHistory = Rc<RefCell<TransducerHistory>>;

/// Creates a shared history with the given range expansion margin.
pub fn new_shared_history(range_margin: f64) -> SharedHistory {
    Rc::new(RefCell::new(TransducerHistory::new(range_margin)))
}

/// Store for the variables monitored during the simulation.
///
/// Lives outside the coupled model so it can be read once the
/// simulation has finished, since `Coupled` takes ownership of the atomic components.
#[derive(Debug)]
pub struct TransducerHistory {
    q_error_history: Vec<Quaternion>,
    w_history: Vec<Vec3>,
    rw_speeds_history: Vec<Vec3>,
    q_error_range: (f64, f64),
    w_history_range: (f64, f64),
    rw_speeds_history_range: (f64, f64),
    range_margin: f64,
}

impl TransducerHistory {
    pub fn new(range_margin: f64) -> Self {
        Self {
            q_error_history: Vec::new(),
            w_history: Vec::new(),
            rw_speeds_history: Vec::new(),
            q_error_range: (0.0, 0.0),
            w_history_range: (0.0, 0.0),
            rw_speeds_history_range: (0.0, 0.0),
            range_margin,
        }
    }

    /// Attitude error history.
    pub fn get_q_error_history(&self) -> &[Quaternion] {
        self.q_error_history.as_slice()
    }

    /// Satellite angular velocity history.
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

    /// Records an attitude error sample and updates its range.
    pub fn push_q_error(&mut self, q_error: Quaternion) {
        self.q_error_history.push(q_error);
        let values = [q_error.0.i, q_error.0.j, q_error.0.k];
        self.q_error_range = update_range(self.q_error_range, &values);
    }

    /// Records an angular velocity sample and updates its range.
    pub fn push_w(&mut self, w: Vec3) {
        self.w_history.push(w);
        let values = [w.0.x, w.0.y, w.0.z];
        self.w_history_range = update_range(self.w_history_range, &values);
    }

    /// Records a wheel speeds sample and updates its range.
    pub fn push_rw_speeds(&mut self, rw_speeds: Vec3) {
        self.rw_speeds_history.push(rw_speeds);
        let values = [rw_speeds.0.x, rw_speeds.0.y, rw_speeds.0.z];
        self.rw_speeds_history_range = update_range(self.rw_speeds_history_range, &values);
    }
}

/// Updates the observed minimum and maximum with a set of values.
fn update_range(compare: (f64, f64), values: &[f64]) -> (f64, f64) {
    values.iter().fold(compare, |(min_v, max_v), &val| {
        (f64::min(min_v, val), f64::max(max_v, val))
    })
}

/// Simulation monitoring component.
///
/// It takes no part in the dynamics or the control: it only records the attitude
/// error, the angular velocity and the reaction wheel speeds.

pub struct Transducer {
    pub component: Component,
    pub sigma: f64, /// Time until the next activation.
    pub history: SharedHistory, /// Shared telemetry history.
    pub i_w: InPort<Vec3>,
    pub i_qerror: InPort<Quaternion>,
    pub i_rw_speeds: InPort<Vec3>,
}

impl Transducer {
    pub fn new(name: &str, history: SharedHistory) -> Self {
        let mut component = Component::new(name);
        let i_w = component.add_in_port::<Vec3>("i_w");
        let i_qerror = component.add_in_port::<Quaternion>("i_qerror");
        let i_rw_speeds = component.add_in_port::<Vec3>("i_rw_speeds");
        Self {
            sigma: f64::INFINITY, // The transducer is passive: it only reacts to external events
            history,
            i_w,
            i_qerror,
            i_rw_speeds,
            component,
        }
    }
}

impl Atomic for Transducer {
    fn get_component(&self) -> &Component {
        &self.component
    }

    fn get_component_mut(&mut self) -> &mut Component {
        &mut self.component
    }

    fn delta_int(&mut self) {
        // deltint implementation for Rust
        transducer_imp::delta_int(self);
    }

    fn delta_ext(&mut self, e: f64) {
        // deltext implementation for Rust
        transducer_imp::delta_ext(self, e);
    }

    fn lambda(&self) {
        // lambda implementation for Rust
        transducer_imp::lambda(self);
    }

    fn ta(&self) -> f64 {
        self.sigma
    }
}
