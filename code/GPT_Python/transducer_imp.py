import logging
from xdevs import PHASE_ACTIVE, get_logger
import time

logger = get_logger(__name__, logging.DEBUG)

PHASE_DONE = "done"

class TransducerImp:
    def __init__(self):
        pass
    
    def deltint(self, transducer):
        transducer.clock += transducer.sigma
        if transducer.phase == PHASE_ACTIVE:
            avg_ta = 0
            throughput = 0
            if transducer.jobs_solved:
                avg_ta = transducer.total_ta / len(transducer.jobs_solved)
                throughput = len(transducer.jobs_solved) / transducer.clock if transducer.clock > 0 else 0
            logger.info(f'End time: {transducer.clock}')
            logger.info(f'Jobs arrived: {len(transducer.jobs_arrived)}')
            logger.info(f'Jobs solved: {len(transducer.jobs_solved)}')
            logger.info(f'Average TA: {avg_ta}')
            logger.info(f'Throughput: {throughput}')
            transducer.hold_in(PHASE_DONE, 0)
        else:
            transducer.passivate()

    def deltext(self, e, transducer):
        transducer.clock += e
        if transducer.phase == PHASE_ACTIVE:
            if transducer.i_arrived:
                job = transducer.i_arrived.get()
                logger.info(f'Starting job {job.name} @ t = {transducer.clock} @ t = {time.time_ns()}')
                job.time = transducer.clock
                transducer.jobs_arrived.append(job)

            if transducer.i_solved:
                job = transducer.i_solved.get()
                logger.info(f'Job {job.name} finished @ t = {transducer.clock} @ t = {time.time()}')
                transducer.total_ta += transducer.clock - job.time
                transducer.jobs_solved.append(job)
        transducer.continuef(e)

    def lambdaf(self, transducer):
        if transducer.phase == PHASE_DONE:
            transducer.o_out.add(True)
