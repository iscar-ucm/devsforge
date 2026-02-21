public class TransducerImp {

    public TransducerImp() {
    }

    public void deltint(Transducer transducer) {
        transducer.clock = transducer.clock + transducer.getSigma();
        double throughput;
        double avgTaTime;
        if (transducer.phaseIs("active")) {
            if (!transducer.jobsSolved.isEmpty()) {
                avgTaTime = transducer.totalTa / transducer.jobsSolved.size();
                if (transducer.clock > 0.0) {
                    throughput = transducer.jobsSolved.size() / transducer.clock;
                } else {
                    throughput = 0.0;
                }
            } else {
                avgTaTime = 0.0;
                throughput = 0.0;
            }
            Transducer.LOGGER.info("End time: " + transducer.clock);
            Transducer.LOGGER.info("Jobs arrived : " + transducer.jobsArrived.size());
            Transducer.LOGGER.info("Jobs solved : " + transducer.jobsSolved.size());
            Transducer.LOGGER.info("Average TA = " + avgTaTime);
            Transducer.LOGGER.info("Throughput = " + throughput);
            transducer.holdIn("done", 0);
        } else {
            transducer.passivate();
        }        
    }

    public void deltext(double e, Transducer transducer) {
        transducer.resume(e);
        transducer.clock = transducer.clock + e;
        if (transducer.phaseIs("active")) {
            if (!transducer.iArrived.isEmpty()) {
                Job job = transducer.iArrived.getSingleValue();
                Transducer.LOGGER.fine("Start job " + job.id + " @ t = " + transducer.clock);
                job.time = transducer.clock;
                transducer.jobsArrived.add(job);
            }
            if (!transducer.iSolved.isEmpty()) {
                for(Job job : transducer.iSolved.getValues()) {
                    transducer.totalTa += (transducer.clock - job.time);
                    Transducer.LOGGER.fine("Finish job " + job.id + " @ t = " + transducer.clock);
                    job.time = transducer.clock;
                    transducer.jobsSolved.add(job);
                }
            }
        }        
    }

    public void lambda(Transducer transducer) {
        if (transducer.phaseIs("done")) {
            Job job = new Job("null");
            transducer.oOut.addValue(job);
        }        
    }
}