# Órbita Menor

Exploración espacial 3D para navegador: siete planetas en órbita, dos cometas y una pequeña nave con la que puedes aterrizar, salir a pie y volver a despegar. [Jugar en el navegador](https://orbita-menor.lluisalillu.chatgpt.site).

## Ejecutarlo localmente

Necesitas Node.js 20 o posterior, npm, y LLVM Clang + LLD con destino WebAssembly. En Arch: `sudo pacman -S clang lld`. El build busca `clang++` en el PATH; puedes elegir otro ejecutable con `WASM_CXX`.

```sh
npm ci
npm run dev
```

Abre <http://127.0.0.1:4173>. No necesita credenciales, base de datos ni backend. `npm test` reconstruye el juego y ejecuta la suite. `npm run build` genera `dist/`, que se puede servir con cualquier alojamiento estático. No lo abras con `file://`: el módulo WebAssembly se carga por HTTP.

## Controles

- **Ordenador:** W/S para acelerar y frenar, Mayús para impulso, y arrastra el ratón para dirigir la nave. Consulta los botones de contexto para aterrizar, salir y despegar.
- **Móvil:** desliza hacia arriba o abajo en la mitad izquierda para acelerar o frenar, y arrastra con el otro dedo en la derecha para orientar la nave. Al soltar, conservas la inercia.

## Cómo funciona

- `src/orbit.js` conecta los controles, el bucle de simulación, el aterrizaje y la cámara. Three.js dibuja la escena con WebGL 2; `src/software-renderer.js` ofrece una alternativa Canvas 2D.
- `src/flight.cpp` (C++20) se compila a WebAssembly con Clang y LLD, sin libc, WASI ni Emscripten. Integra posición, velocidad, empuje, freno y gravedad de varios cuerpos por paso fijo de 120 Hz. `src/flight-physics.js` comunica los datos al módulo y ofrece la misma simulación en JavaScript como alternativa. Las órbitas analíticas, los controles y el renderizado se quedan en JavaScript.
- `src/orbits.js` calcula órbitas elípticas con la ecuación de Kepler. Las distancias y periodos se ajustan para jugar. Los planetas no se perturban entre sí y el aterrizaje está asistido.
- `web/art/` contiene las texturas originales incluidas. Los scripts Python en `scripts/` documentan su generación (NumPy y Pillow); no hacen falta para jugar ni compilar.

Si quieres leer el código, empieza por `test/gravity.test.js` y `src/gravity.js`. Luego busca el paso de física en `src/orbit.js` y compáralo con `src/flight.cpp`.

## Escala y crucero

Los siete mundos ficticios usan radios y semiejes orbitales de referencia del Sistema Solar. Consulta la [ficha de datos planetarios de NASA](https://nssdc.gsfc.nasa.gov/planetary/factsheet/) y los [parámetros físicos de JPL](https://ssd.jpl.nasa.gov/planets/phys_par.html). El relieve, la nave y el vuelo local siguen ajustados al juego, no están a escala física. El crucero superlumínico es una mecánica de ficción; `1c` equivale a 299.792,458 km/s y no se acorta el recorrido.

El panorama estelar de 2048 × 1024 se puede regenerar con `python scripts/make-stellar-panorama.py` (NumPy y Pillow; no hacen falta para jugar). En el vacío la nave no frena con aire: enciende dos retropropulsores orientados hacia delante.

Para viajar: abre **Carta**, elige destino, selecciona de **1× c** a **10× c** y pulsa **Crucero** (o `L`). La nave sale del crucero al acercarse. Cancela con `S`, Escape, el botón de crucero o el gesto de freno de la mitad izquierda.

**Manual (M):** da gas con W o deslizando hacia arriba a la izquierda; el multiplicador limita la velocidad, pero tú eliges cuándo acelerar. Suelta para mantener lo alcanzado. Gira con el ratón o el gesto derecho; S, el gesto de freno o Escape regresan al vuelo local. Para probarlo apunta al Sol desde Carta, activa Manual y acelera. No hay piloto automático ni protección contra el impacto solar en este modo.
