use xdevs::modeling::{Atomic, Component, InPort, OutPort};
use crate::transducer_imp;
use crate::job::Job;

pub struct Transducer {
    pub component: Component,
    pub sigma: f64,
    pub i_req: InPort<usize>,
    pub i_res: InPort<Job>,
    pub o_stop: OutPort<bool>,
}

impl Transducer {
    pub fn new(name: &str, time: f64) -> Self {
        let mut component = Component::new(name);
        let i_req = component.add_in_port::<usize>("i_req");
        let i_res = component.add_in_port::<Job>("i_res");
        let o_stop = component.add_out_port::<bool>("o_stop");
        Self {
            sigma: time,
            i_req,
            i_res,
            o_stop,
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
