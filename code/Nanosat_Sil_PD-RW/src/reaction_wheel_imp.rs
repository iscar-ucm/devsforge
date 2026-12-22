use crate::reaction_wheel::ReactionWheel;
use crate::types::Vec3;

/// Computes the wheel speed derivative from the received torque.
fn compute_derivatives(reaction_wheel: &mut ReactionWheel) {
    let Some(torque) = reaction_wheel.torque else {
        return;
    };
    if let Some(inertia_inv) = reaction_wheel.inertia_rw.try_inverse() {
        // The torque on the wheels is opposite to the control torque applied to the satellite
        reaction_wheel.rw_speeds_dot = Vec3(inertia_inv * -torque.0);
    }
}

/// Integrates the wheel state with explicit Euler, applies the
/// speed saturation and updates the angular momentum.
fn compute_next_state(reaction_wheel: &mut ReactionWheel, h: f64) {
    reaction_wheel.rw_speeds =
        Vec3(reaction_wheel.rw_speeds.0 + h * reaction_wheel.rw_speeds_dot.0);
    reaction_wheel.rw_speeds = reaction_wheel
        .rw_speeds
        .clamp(-reaction_wheel.max_speed_rw, reaction_wheel.max_speed_rw);
    reaction_wheel.h_rw = Vec3(reaction_wheel.inertia_rw * reaction_wheel.rw_speeds.0);
}

/// Integrates the wheel state with explicit Euler, applies the
/// speed saturation and updates the angular momentum.
pub fn delta_int(reaction_wheel: &mut ReactionWheel) {
    compute_next_state(reaction_wheel, reaction_wheel.h);
    reaction_wheel.sigma = f64::INFINITY;
}

/// Updates the physical state of the wheels after integration.
pub fn delta_ext(reaction_wheel: &mut ReactionWheel, e: f64) {
    reaction_wheel.sigma -= e;
    // Safety: reading messages on atomic model's input port at delta_ext
    reaction_wheel.torque = unsafe { reaction_wheel.i_torque.get_values().first().copied() };
    compute_derivatives(reaction_wheel);
    reaction_wheel.sigma = reaction_wheel.time;
}

/// Receives the torque from the controller and recomputes the derivatives.
pub fn lambda(reaction_wheel: &ReactionWheel) {
    // Safety: adding message on atomic model's output port at lambda
    unsafe { reaction_wheel.o_h_rw.add_value(reaction_wheel.h_rw) };
    // Safety: adding message on atomic model's output port at lambda
    unsafe {
        reaction_wheel
            .o_rw_speeds
            .add_value(reaction_wheel.rw_speeds)
    };
}
