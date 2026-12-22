use xdevs::modeling::{Atomic, Component, InPort, OutPort};
use crate::satellite_dynamics_imp;
use crate::types::{Quaternion, Vec3};
use nalgebra::Matrix3;

pub struct SatelliteDynamics {
    pub component: Component,
    pub sigma: f64, /// Time until the next integration.
    pub w: Vec3, /// Current angular velocity.
    pub q: Quaternion, /// Current attitude.
    pub wdot: Vec3, /// Angular velocity derivative.
    pub qdot: Quaternion, /// Attitude quaternion derivative.
    pub h_rw: Option<Vec3>, /// Wheel angular momentum (external input).
    pub torque: Option<Vec3>, /// Torque applied to the satellite.
    pub h: f64, /// Integration step (explicit Euler).
    pub i_sat: Matrix3<f64>, /// Satellite inertia matrix.
    pub i_h_rw: InPort<Vec3>,
    pub i_torque: InPort<Vec3>,
    pub o_w: OutPort<Vec3>,
    pub o_q: OutPort<Quaternion>,
}

impl SatelliteDynamics {
    pub fn new(name: &str, time: f64, w0: Vec3, q0: Quaternion, h: f64, i_sat: Matrix3<f64>,) -> Self {
        let mut component = Component::new(name);
        let i_h_rw = component.add_in_port::<Vec3>("i_h_rw");
        let i_torque = component.add_in_port::<Vec3>("i_torque");
        let o_w = component.add_out_port::<Vec3>("o_w");
        let o_q = component.add_out_port::<Quaternion>("o_q");
        Self {
        	sigma: time, // Publishes the initial state immediately and starts the loop
            w: w0,
            q: q0,
            wdot: Vec3::zeros(),
            qdot: Quaternion::identity(),
            h_rw: None,
            torque: None,
            h,
            i_sat,
            i_h_rw,
            i_torque,
            o_w,
            o_q,
            component,
        }
    }
}

impl Atomic for SatelliteDynamics {
    fn get_component(&self) -> &Component {
        &self.component
    }

    fn get_component_mut(&mut self) -> &mut Component {
        &mut self.component
    }

    fn delta_int(&mut self) {
        // deltint implementation for Rust
        satellite_dynamics_imp::delta_int(self);
    }

    fn delta_ext(&mut self, e: f64) {
        // deltext implementation for Rust
        satellite_dynamics_imp::delta_ext(self, e);
    }

    fn lambda(&self) {
        // lambda implementation for Rust
        satellite_dynamics_imp::lambda(self);
    }

    fn ta(&self) -> f64 {
        self.sigma
    }
}
