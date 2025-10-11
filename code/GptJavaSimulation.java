import java.util.logging.Level;
import xdevs.core.modeling.Coupled;
import xdevs.core.simulation.Coordinator;
import xdevs.core.util.DevsLogger;

public class GptJavaSimulation extends Coupled {

    public GptJavaSimulation(String name, double generatorTime, double processorTime, double transducerTime) {
    super(name);

        Generator generator = new Generator("generator", generatorTime);
        Processor processor = new Processor("processor", processorTime);
        Transducer transducer = new Transducer("transducer", transducerTime);

        super.addComponent(generator);
        super.addComponent(processor);
        super.addComponent(transducer);

        super.addCoupling(generator.oOut, processor.iIn);
        super.addCoupling(generator.oOut, transducer.iArrived);
        super.addCoupling(processor.oOut, transducer.iSolved);
        super.addCoupling(transducer.oOut, generator.iStop);
    }

    public static void main(String args[]) {
        DevsLogger.setup(Level.FINE);
        GptJavaSimulation gptjavasimulation = new GptJavaSimulation("gptjavasimulation", 1, 3, 100);
        Coordinator coordinator = new Coordinator(gptjavasimulation);
        coordinator.initialize();
        coordinator.simulate(Long.MAX_VALUE);
        coordinator.exit();
    }

}