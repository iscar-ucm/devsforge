from xdevs.models import Atomic, Port
from generator_imp import GeneratorImp
from job import Job
from xdevs import PHASE_ACTIVE

class Generator(Atomic):
    """Generator atomic model."""

    def __init__(self, name: str, time: float):
        super().__init__(name)

        self.i_stop: Port[bool] = Port(bool, "i_stop")
        self.o_out: Port[Job] = Port(Job, "o_out")

        self.add_in_port(self.i_stop)
        self.add_out_port(self.o_out)

        self.generator_imp = GeneratorImp()

        if time < 1:
            raise ValueError('time must be greater than 0')
        self.gen_t: float = time
        self.job_counter: int = 1

    def initialize(self):
        self.hold_in(PHASE_ACTIVE, self.gen_t)

    def exit(self):
        pass

    def deltint(self):
        self.generator_imp.deltint(self)

    def deltext(self, e):
        self.generator_imp.deltext(e, self)

    def lambdaf(self):
        self.generator_imp.lambdaf(self)
