import java.util.logging.Level;
import xdevs.core.modeling.Coupled;
import xdevs.core.simulation.Coordinator;
import xdevs.core.util.DevsLogger;

public class TestSimulation extends Coupled {

    public TestSimulation(String name, double atomic_2Time, double atomic_3Time, double atomic_4Time) {
    super(name);

        Atomic_2 atomic_2 = new Atomic_2("atomic_2", atomic_2Time);
        Atomic_3 atomic_3 = new Atomic_3("atomic_3", atomic_3Time);
        Atomic_4 atomic_4 = new Atomic_4("atomic_4", atomic_4Time);

        super.addComponent(atomic_2);
        super.addComponent(atomic_3);
        super.addComponent(atomic_4);

        super.addCoupling(atomic_2.OUT_5, atomic_3.IN_7);
        super.addCoupling(atomic_2.OUT_6, atomic_4.IN_8);
    }

    public static void main(String args[]) {
        DevsLogger.setup(Level.FINE);
        TestSimulation testsimulation = new TestSimulation("testsimulation", 0, 0, 0);
        Coordinator coordinator = new Coordinator(testsimulation);
        coordinator.initialize();
        coordinator.simulate(Long.MAX_VALUE);
        coordinator.exit();
    }

}