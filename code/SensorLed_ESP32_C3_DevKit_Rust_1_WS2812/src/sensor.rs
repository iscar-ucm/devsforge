//! Sensor
//!
//! Temperature sensor.

use xdevs::modeling::{Atomic, Component, InPort, OutPort};
use crate::sensor_imp;

pub struct Sensor {
    pub component: Component,
    pub sigma: f64,
    pub period: f64,
    pub temperature: f64,
    pub o_tmp: OutPort<f64>,
}

impl Sensor {
    pub fn new(name: &str, period: f64) -> Self {
        let mut component = Component::new(name);
        let o_tmp = component.add_out_port::<f64>("o_tmp");
        Self {
            sigma: 0.0, // Immediate transition at start
            period,
            temperature: 0.0,
            o_tmp,
            component,
        }
    }
}

impl Atomic for Sensor {
    fn get_component(&self) -> &Component {
        &self.component
    }

    fn get_component_mut(&mut self) -> &mut Component {
        &mut self.component
    }

    fn delta_int(&mut self) {
        // deltint implementation for Rust
        sensor_imp::delta_int(self);
    }

    fn delta_ext(&mut self, e: f64) {
        // deltext implementation for Rust
        sensor_imp::delta_ext(self, e);
    }

    fn lambda(&self) {
        // lambda implementation for Rust
        sensor_imp::lambda(self);
    }

    fn ta(&self) -> f64 {
        self.sigma
    }
}
