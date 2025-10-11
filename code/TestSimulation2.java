import java.util.logging.Level;
import xdevs.core.modeling.Coupled;
import xdevs.core.simulation.Coordinator;
import xdevs.core.util.DevsLogger;

public class TestSimulation2 extends Coupled {

    public TestSimulation2(String name, double cocheTime, double atomic_3Time, double atomic_4Time) {
    super(name);

        Coche coche = new Coche("coche", cocheTime);
        Atomic_3 atomic_3 = new Atomic_3("atomic_3", atomic_3Time);
        Atomic_4 atomic_4 = new Atomic_4("atomic_4", atomic_4Time);

        super.addComponent(coche);
        super.addComponent(atomic_3);
        super.addComponent(atomic_4);

        super.addCoupling(coche.OUT_5, atomic_3.IN_7);
        super.addCoupling(coche.OUT_6, atomic_4.IN_8);
    }

    public static void main(String args[]) {
        DevsLogger.setup(Level.FINE);
        TestSimulation2 testsimulation2 = new TestSimulation2("testsimulation2", 2, 4, 5);
        Coordinator coordinator = new Coordinator(testsimulation2);
        coordinator.initialize();
        coordinator.simulate(Long.MAX_VALUE);
        coordinator.exit();
    }

}