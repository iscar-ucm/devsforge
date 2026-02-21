import xdevs.core.modeling.Atomic;
import xdevs.core.modeling.Port;
import java.util.LinkedList;
import java.util.logging.Logger;

/**
 * Transducer atomic model.
 */
public class Transducer extends Atomic {
	protected TransducerImp transducerImp = new TransducerImp();
	protected Port<Job> iArrived = new Port<>("iArrived");
	protected Port<Job> iSolved = new Port<>("iSolved");
	protected Port<Job> oOut = new Port<>("oOut");
	protected static final Logger LOGGER = Logger.getLogger(Transducer.class.getName());
	protected LinkedList<Job> jobsArrived = new LinkedList<>();
	protected LinkedList<Job> jobsSolved = new LinkedList<>();
	protected double observationTime;
	protected double totalTa;
	protected double clock;

	public Transducer(String name, double time){
		super(name);
		super.addInPort(iArrived);
		super.addInPort(iSolved);
		super.addOutPort(oOut);

		totalTa = 0;
		clock = 0;
		this.observationTime = time;
	}

	@Override
	public void initialize() {
		super.holdIn("active", observationTime);
	}

	@Override
	public void exit() {
	}

	@Override
	public void deltint() {
		// deltint implementation for Java
		this.transducerImp.deltint(this);
	}

	@Override
	public void deltext(double e) {
		// deltext implementation for Java
		this.transducerImp.deltext(e, this);
	}

	@Override
	public void lambda() {
		// lambda implementation for Java
		this.transducerImp.lambda(this);
	}

}
