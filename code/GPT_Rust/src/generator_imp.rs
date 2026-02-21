use crate::generator::Generator;

pub fn delta_int(generator: &mut Generator) {
    generator.count += 1;
    generator.sigma = generator.period;
}

pub fn delta_ext(generator: &mut Generator, e: f64) {
    generator.sigma -= e;
    // Safety: reading messages on atomic model's input port at delta_ext
    if !unsafe { generator.i_stop.is_empty() } {
        generator.sigma = f64::INFINITY;
    }
}

pub fn lambda(generator: &Generator) {
    // Safety: adding message on atomic model's output port at lambda
    unsafe { generator.o_req.add_value(generator.count) };
}
