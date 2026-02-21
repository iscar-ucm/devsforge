public class GeneratorImp {

    public GeneratorImp() {
    }

    public void deltint(Generator generator) {
        generator.jobCounter++;
        generator.holdIn("active", generator.period);         
    }

    public void deltext(double e, Generator generator) {
        generator.resume(e);
        generator.passivate();        
    }

    public void lambda(Generator generator) {
        Job job = new Job("" + generator.jobCounter + "");
        generator.oOut.addValue(job);        
    }
}