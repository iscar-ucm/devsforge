use xdevs::modeling::{Atomic, Component, InPort, OutPort};
use crate::controller_imp;
use crate::types::{Quaternion, Vec3};

pub struct Controller {
    pub component: Component,
    pub sigma: f64, /// Time until the next controller activation.
    pub time: f64, /// Control period.
    pub q_target: Quaternion, /// Target attitude (reference).
    pub kp: f64, /// Proportional gain.
    pub kd: f64, /// Derivative gain.
    pub max_torque_rw: f64, /// Maximum torque saturation of the reaction wheels.
    pub w: Option<Vec3>, /// Last angular velocity received.
    pub q: Option<Quaternion>, /// Last attitude received.
    pub torque: Option<Vec3>, /// Torque computed by the controller.
    pub q_error: Option<Quaternion>, /// Computed attitude error.
    pub i_w: InPort<Vec3>,
    pub i_q: InPort<Quaternion>,
    pub o_torque: OutPort<Vec3>,
    pub o_q_error: OutPort<Quaternion>,
}

impl Controller {
    pub fn new(name: &str, time: f64, q_target: Quaternion, kp: f64, kd: f64, max_torque_rw: f64,) -> Self {
        let mut component = Component::new(name);
        let i_w = component.add_in_port::<Vec3>("i_w");
        let i_q = component.add_in_port::<Quaternion>("i_q");
        let o_torque = component.add_out_port::<Vec3>("o_torque");
        let o_q_error = component.add_out_port::<Quaternion>("o_q_error");
        Self {
            sigma: f64::INFINITY, // Passive state until attitude and angular velocity are received
            time,
            q_target,
            kp,
            kd,
            max_torque_rw,
            w: None,
            q: None,
            torque: None,
            q_error: None,
            i_w,
            i_q,
            o_torque,
            o_q_error,
            component,
        }
    }
}

impl Atomic for Controller {
    fn get_component(&self) -> &Component {
        &self.component
    }

    fn get_component_mut(&mut self) -> &mut Component {
        &mut self.component
    }

    fn delta_int(&mut self) {
        // deltint implementation for Rust
        controller_imp::delta_int(self);
    }

    fn delta_ext(&mut self, e: f64) {
        // deltext implementation for Rust
        controller_imp::delta_ext(self, e);
    }

    fn lambda(&self) {
        // lambda implementation for Rust
        controller_imp::lambda(self);
    }

    fn ta(&self) -> f64 {
        self.sigma
    }
}
