from xdevs import PHASE_PASSIVE, PHASE_ACTIVE
from job import Job

class ProcessorImp:
    def __init__(self):
        pass
    
    def deltint(self, processor):
        processor.passivate()

    def deltext(self, e, processor):
        if processor.phase == PHASE_PASSIVE:
            processor.current_job = processor.i_in.get()
            processor.hold_in(PHASE_ACTIVE, processor.proc_t)
        else:
            processor.continuef(e)

    def lambdaf(self, processor):
        processor.o_out.add(processor.current_job)
