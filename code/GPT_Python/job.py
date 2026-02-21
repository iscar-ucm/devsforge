class Job:
    def __init__(self, name: str):
        """
        Job event class. It represents a job sent by the generator and processed by the processor.
        :param name: job name
        """
        self.name: str = str(name)
        self.time: float = 0
    def __str__(self):
        return self.name