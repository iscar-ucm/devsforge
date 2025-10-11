import java.util.logging.Level;
import xdevs.core.modeling.Coupled;
import xdevs.core.simulation.Coordinator;
import xdevs.core.util.DevsLogger;

public class TestSimulacion extends Coupled {

    public TestSimulacion(String name, double autoTime, double atomic_3Time, double atomic_4Time) {
    super(name);

        Auto auto = new Auto("auto", autoTime);
        Atomic_3 atomic_3 = new Atomic_3("atomic_3", atomic_3Time);
        Atomic_4 atomic_4 = new Atomic_4("atomic_4", atomic_4Time);

        super.addComponent(auto);
        super.addComponent(atomic_3);
        super.addComponent(atomic_4);

        super.addCoupling(auto.OUT_5, atomic_3.IN_7);
        super.addCoupling(auto.OUT_6, atomic_4.IN_8);
    }

    public static void main(String args[]) {
        DevsLogger.setup(Level.FINE);
        TestSimulacion testsimulacion = new TestSimulacion("testsimulacion", 22, 5, 5);
        Coordinator coordinator = new Coordinator(testsimulacion);
        coordinator.initialize();
        coordinator.simulate(Long.MAX_VALUE);
        coordinator.exit();
    }

}