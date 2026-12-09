def buat_indeks(documents):
    indeks = {}
    for doc_id, teks in documents.items():
        for kata in teks.split():
            if kata not in indeks:
                indeks[kata] = set()
            indeks[kata].add(doc_id)
    return indeks


def main():
    try:
        baris_pertama = input().strip()
        if not baris_pertama:
            return
        n = int(baris_pertama)
    except EOFError:
        return

    documents = {}
    jumlah_dokumen = 0
    while jumlah_dokumen < n:
        try:
            bagian = input().strip().split()
        except EOFError:
            break
        if not bagian:
            continue
        doc_id = bagian[0]
        teks = " ".join(bagian[1:])
        documents[doc_id] = teks
        jumlah_dokumen += 1

    indeks = buat_indeks(documents)

    for kata in sorted(indeks.keys()):
        daftar_doc = " ".join(sorted(indeks[kata]))
        print(f"{kata} {daftar_doc}")


if __name__ == "__main__":
    main()