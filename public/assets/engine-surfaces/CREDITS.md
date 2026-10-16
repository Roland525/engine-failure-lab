# Engine manufacturing surfaces

Source assets by Lennart Demes / ambientCG, downloaded 16 October 2026:

- [Metal050C](https://ambientcg.com/a/Metal050C): aluminium colour, GL normal and roughness.
- [Metal027](https://ambientcg.com/a/Metal027): powder-coat GL normal and source roughness.
- [Plastic012A](https://ambientcg.com/a/Plastic012A): moulded-polymer GL normal and source roughness.

All source assets are [CC0 1.0](https://docs.ambientcg.com/license/), including redistribution in games. No account, runtime CDN, API key or paid asset is required.

Files are WebP derivatives of the 1K JPG packages (quality 94): 1024px normal maps, 512px colour/roughness maps, approximately 642 KiB total. Normal maps use OpenGL convention and no colour transform. `cast_roughness`, `coating_roughness`, `polymer_roughness` and `machined_roughness` remap the source roughness to authored manufacturing ranges (respectively 140+70*x, 100+100*x, 130+100*x and 88+65*x in 8-bit linear data). The last remap keeps machined parts satin rather than making them look like crumpled mirror foil. This is an artistic surface interpretation, not measured BMW/Audi roughness.

Map data is cached once across both engines, tiled in model-space UV units and mipmapped by Three.js. No source preview image or unrelated engine model is shipped.
