from xdevs import PHASE_ACTIVE
from job import Job

class GeneratorImp:
    def __init__(self):
        pass
    
    def deltint(self, generator):
        generator.job_counter += 1
        generator.hold_in(PHASE_ACTIVE, generator.gen_t)

    def deltext(self, e, generator):
        generator.continuef(e)
        if generator.i_stop.get():
            generator.passivate()
        elif generator.sigma == float('inf'):
            generator.hold_in(PHASE_ACTIVE, generator.gen_t)

    def lambdaf(self, generator):
        generator.o_out.add(Job(str(generator.job_counter)))
