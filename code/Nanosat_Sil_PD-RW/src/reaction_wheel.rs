use xdevs::modeling::{Atomic, Component, InPort, OutPort};
use crate::reaction_wheel_imp;
use crate::types::Vec3;
use nalgebra::Matrix3;

pub struct ReactionWheel {
    pub component: Component,
    pub sigma: f64, /// Time until the next update.
    pub time: f64, /// Model integration period.
    pub rw_speeds: Vec3, /// Current wheel speeds.
    pub rw_speeds_dot: Vec3, /// Wheel speed derivative (angular acceleration).
    pub h_rw: Vec3, /// Current wheel angular momentum.
    pub torque: Option<Vec3>, /// Torque received from the controller.
    pub inertia_rw: Matrix3<f64>, /// Reaction wheel inertia.
    pub max_speed_rw: f64, /// Maximum allowed wheel speed.
    pub h: f64, /// Integration step (explicit Euler).
    pub i_torque: InPort<Vec3>,
    pub o_h_rw: OutPort<Vec3>,
    pub o_rw_speeds: OutPort<Vec3>,
}

impl ReactionWheel {
    pub fn new(name: &str, time: f64, rw_speeds_initial: Vec3, i_rw: Matrix3<f64>, max_speed_rw: f64, h: f64,) -> Self {
        let mut component = Component::new(name);
        let i_torque = component.add_in_port::<Vec3>("i_torque");
        let o_h_rw = component.add_out_port::<Vec3>("o_h_rw");
        let o_rw_speeds = component.add_out_port::<Vec3>("o_rw_speeds");
        Self {   
            sigma: f64::INFINITY, // Passive state until a torque is received
            time,
            rw_speeds: rw_speeds_initial,
            rw_speeds_dot: Vec3::zeros(),
            h_rw: Vec3(i_rw * rw_speeds_initial.0), // Initial angular momentum of the reaction wheels
            torque: None,
            inertia_rw: i_rw,
            max_speed_rw,
            h,
            i_torque,
            o_h_rw,
            o_rw_speeds,
            component,
        }
    }
}

impl Atomic for ReactionWheel {
    fn get_component(&self) -> &Component {
        &self.component
    }

    fn get_component_mut(&mut self) -> &mut Component {
        &mut self.component
    }

    fn delta_int(&mut self) {
        // deltint implementation for Rust
        reaction_wheel_imp::delta_int(self);
    }

    fn delta_ext(&mut self, e: f64) {
        // deltext implementation for Rust
        reaction_wheel_imp::delta_ext(self, e);
    }

    fn lambda(&self) {
        // lambda implementation for Rust
        reaction_wheel_imp::lambda(self);
    }

    fn ta(&self) -> f64 {
        self.sigma
    }
}
