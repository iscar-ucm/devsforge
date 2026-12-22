use crate::transducer::Transducer;

/// The transducer stays passive: it has no dynamics of its own.
pub fn delta_int(transducer: &mut Transducer) {
    transducer.sigma = f64::INFINITY;
}

/// Stores the newly received samples and updates the observed ranges.
pub fn delta_ext(transducer: &mut Transducer, e: f64) {
    transducer.sigma -= e;
    let mut history = transducer.history.borrow_mut();

    // Safety: reading messages on atomic model's input port at delta_ext
    if let Some(q_error) = unsafe { transducer.i_qerror.get_values().first().copied() } {
        history.push_q_error(q_error);
    }
    // Safety: reading messages on atomic model's input port at delta_ext
    if let Some(w) = unsafe { transducer.i_w.get_values().first().copied() } {
        history.push_w(w);
    }
    // Safety: reading messages on atomic model's input port at delta_ext
    if let Some(rw_speeds) = unsafe { transducer.i_rw_speeds.get_values().first().copied() } {
        history.push_rw_speeds(rw_speeds);
    }
}

/// Produces no output events: it acts only as a logging component.
pub fn lambda(transducer: &Transducer) {
    // TODO: Implement lambda function
    // Example: unsafe { transducer.output_port.add_value(value) };
}
