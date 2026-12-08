import sys
import numpy as np
import matplotlib.pyplot as plt

from processing import (
    BANDS,
    load_hrv_data,
    compute_welch_psd,
    compute_hrv_power,
    compute_coherence_score,
)

def main():
    path = sys.argv[1]
    ibis = load_hrv_data(path)
    ibi_ms = np.array(ibis, dtype=float) * 1000.0
    diffs = np.diff(ibi_ms)
    sq_diffs = diffs ** 2
    sq_mean = np.mean(sq_diffs)
    rmssd = np.sqrt(sq_mean)
    ln_rmnssd = np.log(rmssd)
    print('Sample count:', len(ibi_ms))
    print("Diff count:", len(diffs))
    print("First 10 diffs:", diffs[:10])
    print("Min diff:", np.min(diffs))
    print("Max diff:", np.max(diffs))
    print('RMSSD (ms)', rmssd)
    print('lnRMSSD:', ln_rmnssd)

    freqs_psd, psd = compute_welch_psd(ibis)
    band_values = compute_hrv_power(
        freqs_psd,
        psd,
        bands=BANDS,
    )
    band_total = sum(band_values.values())

    compute_coherence_score(freqs_psd, psd)

    # plt.figure(figsize=(6,6))
    # plt.pie(
    #     band_values.values(),
    #     labels=band_values.keys(),
    #     autopct='%1.1f%%',
    #     startangle=90,
    # )
    # plt.title('HRV Power Distribution')
    # plt.savefig('hrv_power_distribution.png')
    # plt.show()

if __name__ == '__main__':
    main()
