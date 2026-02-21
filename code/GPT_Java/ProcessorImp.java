public class ProcessorImp {

    public ProcessorImp() {      
    }

    public void deltint(Processor processor) {
        processor.clock += processor.getSigma();
        processor.passivate();
    }

    public void deltext(double e, Processor processor) {
        processor.resume(e);
        processor.clock += e;
        if (processor.phaseIs("passive")) {
            processor.currentJob = processor.iIn.getSingleValue();
            processor.holdIn("active", processor.processingTime);
            processor.currentJob.time = processor.clock;
        }
    }

    public void lambda(Processor processor) {
        processor.oOut.addValue(processor.currentJob);
    }
}