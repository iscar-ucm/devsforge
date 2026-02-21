import xdevs.core.modeling.Atomic;
import xdevs.core.modeling.Port;

/**
 * Generator atomic model.
 */
public class Generator extends Atomic {
	protected GeneratorImp generatorImp = new GeneratorImp();
	protected Port<Job> iStop = new Port<>("iStop");
	protected Port<Job> oOut = new Port<>("oOut");
	protected int jobCounter;
	protected double period;

	public Generator(String name, double time){
		super(name);
		super.addInPort(iStop);
		super.addOutPort(oOut);

		this.period = time;
	}

	@Override
	public void initialize() {
		jobCounter = 1;
		this.holdIn("active", period);
	}

	@Override
	public void exit() {
	}

	@Override
	public void deltint() {
		// deltint implementation for Java
		this.generatorImp.deltint(this);
	}

	@Override
	public void deltext(double e) {
		// deltext implementation for Java
		this.generatorImp.deltext(e, this);
	}

	@Override
	public void lambda() {
		// lambda implementation for Java
		this.generatorImp.lambda(this);
	}

}
