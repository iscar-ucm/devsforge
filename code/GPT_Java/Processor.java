import xdevs.core.modeling.Atomic;
import xdevs.core.modeling.Port;

/**
 * Processor atomic model.
 */
public class Processor extends Atomic {
	protected ProcessorImp processorImp = new ProcessorImp();
	protected Port<Job> iIn = new Port<>("iIn");
	protected Port<Job> oOut = new Port<>("oOut");
	protected Job currentJob = null;
	protected double processingTime;
	protected double clock;

	public Processor(String name, double time){
		super(name);
		super.addInPort(iIn);
		super.addOutPort(oOut);

		this.processingTime = time;
		this.clock = 0;
	}

	@Override
	public void initialize() {
		super.passivate();
	}

	@Override
	public void exit() {
	}

	@Override
	public void deltint() {
		// deltint implementation for Java
		this.processorImp.deltint(this);
	}

	@Override
	public void deltext(double e) {
		// deltext implementation for Java
		this.processorImp.deltext(e, this);
	}

	@Override
	public void lambda() {
		// lambda implementation for Java
		this.processorImp.lambda(this);
	}

}
