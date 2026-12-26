# Ottawa Ice Finder

[**Open Ottawa Ice Finder**](https://kyrke.github.io/ottawa-ice-finder/)

Find indoor public and family skating in Ottawa by date, time and distance. Compare cycling and driving times, star rinks, see a weekend together, or export a skate to your calendar. This independent project excludes adult-only sessions. Always check rink notices before leaving.

## Try it locally

From the project root, use Python 3 to serve the browser files.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open http://127.0.0.1:8000/ and choose a neighbourhood. Use Node.js 24 to run the test suite without installing packages.

```sh
node --test tests/*.cjs
```

## How it works

- **Schedules.** The app starts with bundled data and checks current sources on opening. The City feed comes from [OttRec](https://ottrec.ca/). Three [Sensplex](https://sensplex.ca/places-spaces/rentals/public-skating) schedules come from public sheets. The schedule parser applies dated notices and cancellations. Coverage depends on published dates.
- **Location.** Municipal address points are grouped into local files. See the Python builder for the CSV source and rebuild command. Some searches use Geo.ca and postal prefixes may go to Zippopotam.us. Routing sends coordinates to FOSSGIS. The map uses Leaflet and OpenStreetMap tiles. Saved home and favourites stay in browser storage.
- **Best options.** Rank within each date by usable skating minutes minus round-trip travel. Skate now also subtracts waiting. Identified free sessions break ties. Missing trip times and sessions below the minimum get no top pick.
- **Refresh.** Run `node refresh.cjs` with curl and internet access to update local snapshots. Inspect the changes and run tests. Failed sources retain previous data. The holiday fixtures in tests are deliberately frozen.

## Contributing

Create a short-lived branch, make one change, add a regression test and open a pull request against main. Review the diff and test results before merging. Keep home addresses, personal screenshots and tokens out of issues and commits.

GitHub Actions tests pushes and pull requests. Successful builds of main publish the dist folder to GitHub Pages. The app checks schedules in the browser. To update the bundled fallback, review and commit the refreshed JSON files.

## Credits

Preserve the attribution supplied in the schedule feed and displayed in the app, the City of Ottawa municipal data credits, OpenStreetMap credits and the bundled Leaflet licence. Review third-party reuse terms before public distribution. No open-source licence has been selected for the original app code.

## Swimming

[Open swimming](https://kyrke.github.io/ottawa-ice-finder/?activity=swim) for indoor public, wave and leisure swims. “With slide” requires an explicit session label. Check the facility for current availability and admission rules. Home and travel mode are shared. Favourites and filters are separate for each activity.

Run `node refresh-pools.cjs` for the swimming snapshot, or pass the path to a downloaded OttRec JSON export. Review changes to `dist/pools.json` and source notices before running the tests and publishing. The pool feed and skating feeds can be refreshed independently.
