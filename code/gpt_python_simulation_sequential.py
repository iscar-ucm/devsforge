import logging
from xdevs import get_logger
from xdevs.sim import Coordinator
from xdevs.models import Coupled
from generator import Generator
from processor import Processor
from transducer import Transducer

logger = get_logger(__name__, logging.DEBUG)

class GptPythonSimulationSequential(Coupled):
    """Simulation Python GPT"""

    def __init__(self, name: str):
        super().__init__(name)

        # Important! Complete parameters for each of the following constructors:
        # Generator(name: str, float: time:)
        generator = Generator("generator", 1)
        # Processor(name: str, float: time:)
        processor = Processor("processor", 3)
        # Transducer(name: str, float: time:)
        transducer = Transducer("transducer", 100)

        self.add_component(generator)
        self.add_component(processor)
        self.add_component(transducer)

        self.add_coupling(generator.o_out, processor.i_in)
        self.add_coupling(generator.o_out, transducer.i_arrived)
        self.add_coupling(processor.o_out, transducer.i_solved)
        self.add_coupling(transducer.o_out, generator.i_stop)


if __name__ == '__main__':
    gpt_python_simulation_sequential = GptPythonSimulationSequential("gpt_python_simulation_sequential")
    coord = Coordinator(gpt_python_simulation_sequential)
    coord.initialize()
    coord.simulate()