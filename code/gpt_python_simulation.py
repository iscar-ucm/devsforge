import logging
from xdevs import get_logger
from xdevs.sim import Coordinator
from xdevs.models import Coupled
from generator import Generator
from processor import Processor
from transducer import Transducer

logger = get_logger(__name__, logging.DEBUG)

class GptPythonSimulation(Coupled):
    def __init__(self, name: str, generator_time: float, processor_time: float, transducer_time: float):
        super().__init__(name)

        generator = Generator("generator", generator_time)
        processor = Processor("processor", processor_time)
        transducer = Transducer("transducer", transducer_time)

        self.add_component(generator)
        self.add_component(processor)
        self.add_component(transducer)

        self.add_coupling(generator.o_out, processor.i_in)
        self.add_coupling(generator.o_out, transducer.i_arrived)
        self.add_coupling(processor.o_out, transducer.i_solved)
        self.add_coupling(transducer.o_out, generator.i_stop)

if __name__ == '__main__':
    gptpythonsimulation = GptPythonSimulation("gptpythonsimulation", 1, 3, 100)
    coord = Coordinator(gptpythonsimulation)
    coord.initialize()
    coord.simulate()