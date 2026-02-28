/*
 * Simulation Rust GPT
 */

use xdevs::{
    impl_coupled,
    modeling::Coupled,
    simulation::rt::{RootCoordinator, RootCoordinatorConfig},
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

pub struct GptRustSimulationRt {
    coupled: Coupled,
}

impl GptRustSimulationRt {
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

impl_coupled!(GptRustSimulationRt);

#[tokio::main]
async fn main() {
    let subscriber = tracing_subscriber::fmt()
        .with_max_level(tracing::Level::DEBUG)
        .with_ansi(false)
        .finish();

    // Use that subscriber to process traces emitted after this point
    tracing::subscriber::set_global_default(subscriber).unwrap();

    // Real-time simulation configuration
    let time_scale = 1.;
    let max_jitter = None;
    let output_capacity = Some(10);
    let input_buffer = Some(10);
    let input_window = None;

    let config = RootCoordinatorConfig::new(
        time_scale,
        max_jitter,
        output_capacity,
        input_buffer,
        input_window,
    );

    // TODO: Configure simulation parameters
    let period = 3.;
    let time = 1.;
    let observation = 10.;
    
    let gpt_rust_simulation_rt = GptRustSimulationRt::new("gpt_rust_simulation_rt", period, time, observation);
    let coupled: Coupled = gpt_rust_simulation_rt.into();

    let simulator = RootCoordinator::new(coupled, config);

    // TODO: Set appropriate simulation time
    simulator.simulate(observation + 10.).await;
}
