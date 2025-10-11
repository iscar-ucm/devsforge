/*
 Class Auto
*/
import xdevs.core.modeling.Atomic;
import xdevs.core.modeling.Port;
int a

public class Auto extends Atomic {
	protected AutoImp autoImp = new AutoImp();
	protected Port<Data> OUT_5 = new Port<>("OUT_5");
	protected Port<Data> OUT_6 = new Port<>("OUT_6");

	public Auto(String name, double time){
		super(name);
		super.addOutPort(OUT_5);
		super.addOutPort(OUT_6);

	}

	@Override
	public void initialize() {
	}

	@Override
	public void exit() {
	}

	@Override
	public void deltint() {
		// deltint implementation for Java
		this.autoImp.deltint(this);
	}

	@Override
	public void deltext(double e) {
		// deltext implementation for Java
		this.autoImp.deltext(e, this);
	}

	@Override
	public void lambda() {
		// lambda implementation for Java
		this.autoImp.lambda(this);
	}

}
