hrv
===

Python tools for computing various data based on HRV (Heart Rate Variability) data. Dependencies are managed with the `uv` package manager.

## Data Format
All input data is expected in the format of a plain-text file, containing a list of Inter-Beat Intervals (IBIs) represented as decimal integers (number of milliseconds) and separated by newlines.

## Programs
* **main.py** - Debug/utility program for computation on the command line; eg: `uv run main.py /path/to/hrv_data.txt`
* **web.py** - FastAPI-based HTTP API server. eg: `uv run fastapi dev web.py`
    * POST /process with a multipart uploaded file called "file", containing the data in the format described above.
    * receive: application/json payload of the format `{"results": {"lf": <lf band power>, "hf": <hf band power>, "mf": <mf band power>}, "ln_rmssd": <computed lnRMSSD score>, "cs": <computed coherence score>}`

## License
Public domain. See the file named `UNLICENSE` you received with this code.
