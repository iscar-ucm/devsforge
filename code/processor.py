from xdevs.models import Atomic, Port
from processor_imp import ProcessorImp
from job import Job

class Processor(Atomic):
    """Processor atomic model."""

    def __init__(self, name: str, time: float):
        super().__init__(name)

        self.i_in: Port[Job] = Port(Job, "i_in")
        self.o_out: Port[Job] = Port(Job, "o_out")

        self.add_in_port(self.i_in)
        self.add_out_port(self.o_out)

        self.processor_imp = ProcessorImp()

        if time < 1:
            raise ValueError('time must be greater than 0')
        self.current_job: Job | None = None
        self.proc_t: float = time

    def initialize(self):
        self.passivate()

    def exit(self):
        pass

    def deltint(self):
        self.processor_imp.deltint(self)

    def deltext(self, e):
        self.processor_imp.deltext(e, self)

    def lambdaf(self):
        self.processor_imp.lambdaf(self)
