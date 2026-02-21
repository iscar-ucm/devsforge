use xdevs::modeling::{Atomic, Component, InPort, OutPort};
use crate::generator_imp;

pub struct Generator {
    pub component: Component,
    pub sigma: f64,
    pub period: f64,
    pub count: usize,
    pub i_stop: InPort<bool>,
    pub o_req: OutPort<usize>,
}

impl Generator {
    pub fn new(name: &str, period: f64) -> Self {
        let mut component = Component::new(name);
        let i_stop = component.add_in_port::<bool>("i_stop");
        let o_req = component.add_out_port::<usize>("o_req");
        Self {
            sigma: 0.,
            period,
            count: 0,
            i_stop,
            o_req,
            component,
        }
    }
}

impl Atomic for Generator {
    fn get_component(&self) -> &Component {
        &self.component
    }

    fn get_component_mut(&mut self) -> &mut Component {
        &mut self.component
    }

    fn delta_int(&mut self) {
        // deltint implementation for Rust
        generator_imp::delta_int(self);
    }

    fn delta_ext(&mut self, e: f64) {
        // deltext implementation for Rust
        generator_imp::delta_ext(self, e);
    }

    fn lambda(&self) {
        // lambda implementation for Rust
        generator_imp::lambda(self);
    }

    fn ta(&self) -> f64 {
        self.sigma
    }
}
