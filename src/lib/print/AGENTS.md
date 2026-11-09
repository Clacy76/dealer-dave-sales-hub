# General signage architecture
- General signs use separate dealer-scoped signs, destinations, scans and immutable jobs, preserving the vehicle QR and print pipeline.
- Manager-approved exact dealer URLs and owner-confirmed stable public origins gate production; anonymous resolver returns only public labels and an approved destination, never customer records.
- Uploaded sign media stays inside dealer-scoped designs; fixed black/white QR includes four-module quiet zones and export validation is repeated in database triggers.