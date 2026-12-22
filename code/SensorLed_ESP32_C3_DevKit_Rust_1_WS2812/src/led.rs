use xdevs::modeling::{Atomic, Component, InPort, OutPort};
use crate::hardware::LedColor;
use crate::led_imp;

pub struct Led {
    pub component: Component,
    pub sigma: f64,
    pub threshold_warm: f64,
    pub threshold_hot: f64,
    pub current_color: LedColor,
    pub i_tmp: InPort<f64>,
}

impl Led {
    pub fn new(name: &str, threshold_warm: f64, threshold_hot: f64) -> Self {
        let mut component = Component::new(name);
        let i_tmp = component.add_in_port::<f64>("i_tmp");
        Self {
            sigma: f64::INFINITY, // Passive model, only reacts to inputs
            threshold_warm,
            threshold_hot,
            current_color: LedColor::Off,
            i_tmp,
            component,
        }
    }
}

impl Atomic for Led {
    fn get_component(&self) -> &Component {
        &self.component
    }

    fn get_component_mut(&mut self) -> &mut Component {
        &mut self.component
    }

    fn delta_int(&mut self) {
        // deltint implementation for Rust
        led_imp::delta_int(self);
    }

    fn delta_ext(&mut self, e: f64) {
        // deltext implementation for Rust
        led_imp::delta_ext(self, e);
    }

    fn lambda(&self) {
        // lambda implementation for Rust
        led_imp::lambda(self);
    }

    fn ta(&self) -> f64 {
        self.sigma
    }
}
