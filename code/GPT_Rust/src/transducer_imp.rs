use crate::transducer::Transducer;

pub fn delta_int(transducer: &mut Transducer) {
    transducer.sigma = f64::INFINITY;
    println!("TRANSDUCER FINISHED");
}

pub fn delta_ext(transducer: &mut Transducer, e: f64) {
    transducer.sigma -= e;
    let t = transducer.component.get_t_last() + e;
    // Safety: reading messages on atomic model's input port at delta_ext
    for job in unsafe { transducer.i_req.get_values() }.iter() {
        println!("generator sent job {job} at time {t}");
    }
    // Safety: reading messages on atomic model's input port at delta_ext
    for job in unsafe { transducer.i_res.get_values() }.iter() {
        println!(
            "processor processed job {} after {} seconds at time {t}",
            job.0, job.1
        );
    }
}

pub fn lambda(transducer: &Transducer) {
    // Safety: adding message on atomic model's output port at lambda
    unsafe { transducer.o_stop.add_value(true) };
}
