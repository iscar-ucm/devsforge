/*
 * Simulation Rust GPT
 */

use xdevs::{
    impl_coupled,
    modeling::Coupled,
    simulation::RootCoordinator,
};

pub mod generator;
pub mod generator_imp;
pub mod processor;
pub mod processor_imp;
pub mod transducer;
pub mod transducer_imp;
pub mod job;

pub use generator::Generator;
pub use processor::Processor;
pub use transducer::Transducer;

pub struct GptRustSimulationSequential {
    coupled: Coupled,
}

impl GptRustSimulationSequential {
    pub fn new(name: &str, req_period: f64, proc_time: f64, obs_time: f64) -> Self {
        let mut coupled = Coupled::new(name);

        // Important! Complete parameters for each of the following constructors:
        let generator = Generator::new("generator", req_period);
        let processor = Processor::new("processor", proc_time);
        let transducer = Transducer::new("transducer", obs_time);

        coupled.add_component(Box::new(generator));
        coupled.add_component(Box::new(processor));
        coupled.add_component(Box::new(transducer));

        coupled.add_ic("generator", "o_req", "processor", "i_req");
        coupled.add_ic("generator", "o_req", "transducer", "i_req");
        coupled.add_ic("processor", "o_res", "transducer", "i_res");
        coupled.add_ic("transducer", "o_stop", "generator", "i_stop");

        Self { coupled }
    }
}

impl_coupled!(GptRustSimulationSequential);

fn main() {
    let period = 3.;
    let time = 1.;
    let observation = 50.;
    
    let gpt_rust_simulation_sequential = GptRustSimulationSequential::new("gpt_rust_simulation_sequential", period, time, observation);
    let coupled: Coupled = gpt_rust_simulation_sequential.into();
    let mut simulator = RootCoordinator::new(coupled);
    simulator.simulate(f64::INFINITY)
}
