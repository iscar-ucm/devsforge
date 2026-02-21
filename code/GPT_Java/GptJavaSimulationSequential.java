import java.util.logging.Level;
import xdevs.core.modeling.Coupled;
import xdevs.core.simulation.Coordinator;
import xdevs.core.util.DevsLogger;

/**
 * Simulation Java GPT
 */
public class GptJavaSimulationSequential extends Coupled {

    public GptJavaSimulationSequential(String name) {
        super(name);

        // Important! Complete parameters for each of the following constructors:
        // Generator(String name, double time)
        Generator generator = new Generator("generator", 1);
        // Processor(String name, double time)
        Processor processor = new Processor("processor", 3);
        // Transducer(String name, double time)
        Transducer transducer = new Transducer("transducer", 100);

        super.addComponent(generator);
        super.addComponent(processor);
        super.addComponent(transducer);

        super.addCoupling(generator.oOut, processor.iIn);
        super.addCoupling(processor.oOut, transducer.iSolved);
        super.addCoupling(transducer.oOut, generator.iStop);
        super.addCoupling(generator.oOut, transducer.iArrived);
    }

    public static void main(String args[]) {
        DevsLogger.setup(Level.FINE);
        GptJavaSimulationSequential gptJavaSimulationSequential = new GptJavaSimulationSequential("gptJavaSimulationSequential");
        Coordinator coordinator = new Coordinator(gptJavaSimulationSequential);
        coordinator.initialize();
        coordinator.simulate(Long.MAX_VALUE);
        coordinator.exit();
    }

}