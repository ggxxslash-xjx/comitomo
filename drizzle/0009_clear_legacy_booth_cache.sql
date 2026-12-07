-- Discard the old mixed-scope cache. Personal booth lookups now bypass storage.
DELETE FROM public_catalog_cache WHERE cache_key GLOB 'placement:v1:*';
