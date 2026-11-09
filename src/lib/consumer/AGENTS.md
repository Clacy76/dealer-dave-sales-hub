# Personal shopping boundaries
- Consumer cars/preferences use principal-partitioned device storage only; never create dealer CRM records from scanning, saving or asking Dave, so personal shopping remains independent of tenant data.
- VIN retrieval uses only the fixed NHTSA endpoint with bounded responses/time and no redirects; QR/listing links are provenance only, because safe arbitrary retrieval is not available.
- AI image extraction and personal Dave require verified authentication and accept only supplied context; no consumer persistence or CRM writes occur server-side.