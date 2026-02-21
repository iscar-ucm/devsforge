# Bin Directory

This folder contains the libraries and binaries required to run DEVS simulations.

## Contents

### xdevs.jar
JAR file of the xDEVS framework for Java, required to compile and execute Java simulations.

- **Repository**: https://github.com/iscar-ucm/xdevs
- **Usage**: Automatically included in the classpath during compilation and execution
- **Docker Location**: `/var/www/html/devsforge/bin/xdevs.jar`

## Docker

✅ **The `xdevs.jar` file is included in the repository** in this `bin/` folder.

- During the Docker build, the file is automatically copied to the container
- No manual action is required
- If you need to update the JAR, replace the `bin/xdevs.jar` file and rebuild the image

## Local Installation

To run Java simulations on your local machine (outside Docker):

1. Download or compile xDEVS for Java from https://github.com/iscar-ucm/xdevs
2. Place the `xdevs.jar` file in this folder (`bin/`)
3. Java simulations will be able to compile and run correctly

## Verification

To verify that the JAR is correctly installed:

```bash
# In Docker
docker exec devsforge-container ls -lh /var/www/html/devsforge/bin/xdevs.jar

# On Windows (local)
dir bin\xdevs.jar

# On Linux/macOS (local)
ls -lh bin/xdevs.jar
```
