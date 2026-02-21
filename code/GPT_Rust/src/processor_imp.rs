use crate::processor::Processor;
use crate::job::Job;

pub fn delta_int(processor: &mut Processor) {
    processor.sigma = f64::INFINITY;
    processor.job = None;
}

pub fn delta_ext(processor: &mut Processor, e: f64) {
    processor.sigma -= e;
    if processor.job.is_none() {
        // Safety: reading messages on atomic model's input port at delta_ext
        processor.job = Some(*unsafe { processor.i_req.get_values() }.first().unwrap());
        processor.sigma = processor.time;
    }
}

pub fn lambda(processor: &Processor) {
    if let Some(job) = processor.job {
        // Safety: adding message on atomic model's output port at lambda
        unsafe { processor.o_res.add_value(Job(job, processor.time)) };
    }
}
