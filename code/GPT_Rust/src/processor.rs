use xdevs::modeling::{Atomic, Component, InPort, OutPort};
use crate::processor_imp;
use crate::job::Job;

pub struct Processor {
    pub component: Component,
    pub sigma: f64,
    pub time: f64,
    pub job: Option<usize>,
    pub i_req: InPort<usize>,
    pub o_res: OutPort<Job>,
}

impl Processor {
    pub fn new(name: &str, time: f64) -> Self {
        let mut component = Component::new(name);
        let i_req = component.add_in_port::<usize>("i_req");
        let o_res = component.add_out_port::<Job>("o_res");
        Self {
            sigma: f64::INFINITY,
            time,
            job: None,
            i_req,
            o_res,
            component,
        }
    }
}

impl Atomic for Processor {
    fn get_component(&self) -> &Component {
        &self.component
    }

    fn get_component_mut(&mut self) -> &mut Component {
        &mut self.component
    }

    fn delta_int(&mut self) {
        // deltint implementation for Rust
        processor_imp::delta_int(self);
    }

    fn delta_ext(&mut self, e: f64) {
        // deltext implementation for Rust
        processor_imp::delta_ext(self, e);
    }

    fn lambda(&self) {
        // lambda implementation for Rust
        processor_imp::lambda(self);
    }

    fn ta(&self) -> f64 {
        self.sigma
    }
}
