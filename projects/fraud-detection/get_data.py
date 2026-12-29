from pathlib import Path
from urllib.request import urlretrieve

URL = "https://storage.googleapis.com/download.tensorflow.org/data/creditcard.csv"

Path("data").mkdir(exist_ok=True)
urlretrieve(URL, "data/creditcard.csv")
print("saved data/creditcard.csv")
