from xdevs.models import Atomic, Port
from transducer_imp import TransducerImp
from xdevs import PHASE_ACTIVE
from job import Job

class Transducer(Atomic):
    """Transducer atomic model."""

    def __init__(self, name: str, time: float):
        super().__init__(name)

        self.i_arrived: Port[Job] = Port(Job, "i_arrived")
        self.i_solved: Port[Job] = Port(Job, "i_solved")
        self.o_out: Port[bool] = Port(bool, "o_out")

        self.add_in_port(self.i_arrived)
        self.add_in_port(self.i_solved)
        self.add_out_port(self.o_out)

        self.transducer_imp = TransducerImp()

        if time < 1:
            raise ValueError('time must be greater than 0')
        self.jobs_arrived: list[Job] = []
        self.jobs_solved: list[Job] = []
        self.total_ta: float = 0
        self.clock: float = 0
        self.obs_t: float = time

    def initialize(self):
        self.hold_in(PHASE_ACTIVE, self.obs_t)

    def exit(self):
        pass

    def deltint(self):
        self.transducer_imp.deltint(self)

    def deltext(self, e):
        self.transducer_imp.deltext(e, self)

    def lambdaf(self):
        self.transducer_imp.lambdaf(self)
