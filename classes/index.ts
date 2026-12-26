import type {ClassPack} from '../platform/application';
import {WORK_ENTRIES} from './entries-work';
import {LIFE_ENTRIES} from './entries-life';
import {OPS_ENTRIES} from './entries-ops';
import {TRADE_ENTRIES} from './entries-trade';
import {CARE_ENTRIES} from './entries-care';
import {FIELD_ENTRIES} from './entries-field';
import {MORE_ENTRIES} from './entries-more';
import {DOCS_ENTRIES} from './entries-docs';
// The class library: classes of the data layer that come ready with the platform, by what exists in the world — a
// country, an airport, a volcano — not by where the data happens to come from. Each is a class written in the
// platform's language and the feeds that fill it from the source library: one class may be fed by several sources,
// each filling the fields it knows, and one source may feed several classes.
//
//   install({packs: classLibrary()})          (install is the platform's, application.ts)
//
// Nothing is in a platform until an administrator brings a class in (class.install): its definition, the sources it
// needs, and its feeds, which the platform's own job then runs when they are due.
const W=(field:string,indicator:string,year?:string)=>({id:'country-'+field.replace(/_/g,'-'),source:'worldbank',operation:'indicator',params:{indicator},key:'iso3',create:false,map:{[field]:'value',...(year?{[year]:'year'}:{})},every:'30d',note:'World Bank indicator '+indicator+', the latest value of each country.'});
export const PACKS:ClassPack[]=[
 {id:'country',title:'Countries',also:'countries nations states world 国家',means:'The countries of the world with their codes, region, people, land and economy.',needs:['countries','worldbank'],
  definition:`class country {
  @layer data
  @means "A country or territory, as the World Bank lists them. Its id is its ISO 3166-1 alpha-3 code."
  name: text, required, searchable "Its English name"
  iso2: text, indexed "ISO 3166-1 alpha-2 code"
  iso3: text, indexed "ISO 3166-1 alpha-3 code"
  region: text, indexed "World Bank region"
  flag: text "Address of a picture of its flag"
  population: number "People, latest estimate"
  area_km2: number "Surface area, square kilometres"
  gdp_usd: number "Gross domestic product, current US dollars"
  gdp_year: number "The year of gdp_usd"
  gdp_per_person_usd: number "Gross domestic product per person, current US dollars"
  gdp_growth_pct: number "Growth of gross domestic product in a year, per cent"
  inflation_pct: number "Consumer prices, change in a year, per cent"
  unemployment_pct: number "Unemployed, per cent of the labour force (ILO estimate)"
  life_expectancy: number "Life expectancy at birth, years"
  fertility: number "Births per woman"
  urban_pct: number "People living in towns and cities, per cent"
  internet_users_pct: number "People using the internet, per cent"
  electricity_access_pct: number "People with electricity, per cent"
  co2_tonnes_per_person: number "Carbon dioxide emitted per person, tonnes a year"
  forest_pct: number "Land under forest, per cent"
  military_spending_pct_gdp: number "Military spending, per cent of gross domestic product"
  health_spending_pct_gdp: number "Health spending, per cent of gross domestic product"
  education_spending_pct_gdp: number "Government spending on education, per cent of gross domestic product"
}`,
  feeds:[
   {id:'country-list',source:'countries',operation:'list',key:'iso3',map:{area_km2:'areaKm2'},every:'30d',note:'Makes the countries: names, codes, region, people, land, flag.'},
   W('gdp_usd','NY.GDP.MKTP.CD','gdp_year'),W('gdp_per_person_usd','NY.GDP.PCAP.CD'),W('gdp_growth_pct','NY.GDP.MKTP.KD.ZG'),W('inflation_pct','FP.CPI.TOTL.ZG'),W('unemployment_pct','SL.UEM.TOTL.ZS'),
   W('life_expectancy','SP.DYN.LE00.IN'),W('fertility','SP.DYN.TFRT.IN'),W('urban_pct','SP.URB.TOTL.IN.ZS'),W('internet_users_pct','IT.NET.USER.ZS'),W('electricity_access_pct','EG.ELC.ACCS.ZS'),
   W('co2_tonnes_per_person','EN.GHG.CO2.PC.CE.AR5'),W('forest_pct','AG.LND.FRST.ZS'),W('military_spending_pct_gdp','MS.MIL.XPND.GD.ZS'),W('health_spending_pct_gdp','SH.XPD.CHEX.GD.ZS'),W('education_spending_pct_gdp','SE.XPD.TOTL.GD.ZS')]},
 {id:'airport',title:'Airports',also:'airports aviation 机场',means:'Airports with airline service or of some size: where they are, their codes, their runways\' country.',needs:['ourairports'],with:['country'],
  definition:`class airport {
  @layer data
  @means "An airport. Its id is its OurAirports identifier (its ICAO code when it has one)."
  name: text, required, searchable "Its name"
  kind: text, indexed "large_airport, medium_airport, small_airport, heliport, seaplane_base or balloonport"
  country: ref country "The country it is in"
  region: text, indexed "ISO 3166-2 region"
  city: text, searchable "The city it serves"
  iata: text, indexed "IATA code"
  icao: text, indexed "ICAO code"
  lat: number "Latitude, degrees"
  lon: number "Longitude, degrees"
  elevation_ft: number "Field elevation, feet"
  scheduled_service: flag "Airlines fly here on a timetable"
  wikipedia: text "Its Wikipedia article"
}`,
  feeds:[{id:'airport-list',source:'ourairports',operation:'airports',params:{types:['large_airport','medium_airport'],count:6000},key:'ident',
   map:{kind:'type',city:'municipality',elevation_ft:'elevationFt',scheduled_service:'scheduledService'},refs:{country:{by:'iso2'}},every:'30d',note:'Large and medium airports of the world.'}]},
 {id:'city',title:'Cities',also:'cities towns places 城市',means:'Cities of 100,000 people and more.',needs:['geonames'],with:['country'],
  definition:`class city {
  @layer data
  @means "A city. Its id is its GeoNames id."
  name: text, required, searchable "Its name, in Latin letters"
  country: ref country "The country it is in"
  population: number "People (the census year varies)"
  kind: text, indexed "PPLC a capital, PPLA the seat of a first-order division, PPL a populated place …"
}`,
  feeds:[{id:'city-list',source:'geonames',operation:'cities',params:{minPopulation:100000,count:6000},key:'geonameid',map:{kind:'featureCode'},refs:{country:{by:'iso2'}},every:'90d',note:'Cities of 100,000 people and more.'}]},
 {id:'volcano',title:'Volcanoes',also:'volcanoes eruptions 火山',means:'Volcanoes active in the last ten thousand years.',needs:['volcanoes'],
  definition:`class volcano {
  @layer data
  @means "A volcano that erupted in the Holocene. Its id is its Global Volcanism Program number."
  name: text, required, searchable "Its name"
  country: text, indexed "The country, as the Global Volcanism Program writes it"
  region: text, indexed "Volcanic region"
  kind: text, indexed "Primary type: stratovolcano, shield, caldera …"
  elevation_m: number "Summit elevation, metres"
  last_eruption_year: number "Last known eruption (negative: before the common era)"
  evidence: text "How the last eruption is known"
  tectonic_setting: text "Tectonic setting"
  rock: text "Major rock type"
  lat: number "Latitude, degrees"
  lon: number "Longitude, degrees"
}`,
  feeds:[{id:'volcano-list',source:'volcanoes',operation:'volcanoes',key:'number',map:{kind:'type',elevation_m:'elevationM',last_eruption_year:'lastEruptionYear',tectonic_setting:'tectonicSetting'},every:'90d'}]},
 {id:'power_plant',title:'Power plants',also:'power plants power stations energy 电厂 发电站',means:'Power plants of the world of 100 megawatts and more.',needs:['powerplants'],with:['country'],
  definition:`class power_plant {
  @layer data
  @means "A power plant. Its id is its Global Power Plant Database id."
  name: text, required, searchable "Its name"
  country: ref country "The country it is in"
  capacity_mw: number "Electrical capacity, megawatts"
  fuel: text, indexed "Primary fuel"
  other_fuel: text "Secondary fuel"
  commissioned: number "The year it started (weighted by capacity)"
  owner: text, searchable "Who owns it"
  generation_gwh: number "Generation in a year, gigawatt hours (reported 2019, else an estimate for 2017)"
  lat: number "Latitude, degrees"
  lon: number "Longitude, degrees"
}`,
  feeds:[{id:'power-plant-list',source:'powerplants',operation:'plants',params:{minMW:100,count:12000},key:'id',map:{capacity_mw:'capacityMW',other_fuel:'otherFuel',generation_gwh:'generationGWh2019'},refs:{country:{by:'iso3'}},every:'180d'}]},
 {id:'heritage_site',title:'World Heritage sites',means:'The properties on UNESCO\'s World Heritage List.',needs:['unesco'],
  definition:`class heritage_site {
  @layer data
  @means "A property on the World Heritage List. Its id is UNESCO's number for it."
  name: text, required, searchable "Its English name"
  category: text, indexed "Cultural, Natural or Mixed"
  inscribed: number "The year it was inscribed"
  area_hectares: number "Area of the property, hectares"
  in_danger: flag "On the List of World Heritage in Danger now"
  countries: list "The states it lies in"
  lat: number "Latitude, degrees"
  lon: number "Longitude, degrees"
}`,
  feeds:[{id:'heritage-site-list',source:'unesco',operation:'heritage_sites',params:{count:1300},key:'id',map:{area_hectares:'areaHectares',in_danger:'inDanger'},every:'90d'}]},
 {id:'exoplanet',title:'Exoplanets',means:'Confirmed planets around other stars.',needs:['exoplanets'],
  definition:`class exoplanet {
  @layer data
  @means "A confirmed planet outside the solar system. Its id is its name."
  mass_earths: number "Mass (or least mass), Earth masses"
  radius_earths: number "Radius, Earth radii"
  period_days: number "Time of one orbit, days"
  distance_parsec: number "Distance from the Sun, parsecs"
  discovered: number, indexed "The year it was discovered"
}`,
  feeds:[{id:'exoplanet-list',source:'exoplanets',operation:'planets',params:{order:'disc_year',desc:'yes',count:8000},key:'pl_name',map:{mass_earths:'pl_bmasse',radius_earths:'pl_rade',period_days:'pl_orbper',distance_parsec:'sy_dist',discovered:'disc_year'},every:'30d'}]},
 {id:'earthquake',title:'Earthquakes',also:'earthquakes quakes seismic 地震',means:'Significant earthquakes of history: the deadly, the damaging and the strong.',needs:['ncei_hazards'],
  definition:`class earthquake {
  @layer data
  @means "A significant earthquake, as NOAA's hazard database lists it. Its id is NOAA's event number."
  location: text, required, searchable "Where it struck"
  country: text, indexed "The country, as NOAA writes it"
  year: number, indexed "The year (negative: before the common era)"
  date: text "The date, as exactly as it is known"
  magnitude: number "Magnitude"
  intensity: number "Modified Mercalli intensity"
  depth_km: number "Depth, kilometres"
  deaths: number "People killed, with what followed from it"
  injuries: number "People injured"
  damage_million_usd: number "Damage, million US dollars of the time"
  houses_destroyed: number "Houses destroyed"
  tsunami: flag "It caused a tsunami"
  lat: number "Latitude, degrees"
  lon: number "Longitude, degrees"
}`,
  feeds:[{id:'earthquake-list',source:'ncei_hazards',operation:'earthquakes',params:{order:'newest',count:400},key:'eventId',
   map:{depth_km:'depthKm',damage_million_usd:'damageMillionUSD',houses_destroyed:'housesDestroyed',lat:'latitude',lon:'longitude'},every:'7d',note:'The 400 latest significant earthquakes.'}]},
 {id:'space_launch',title:'Space launches',means:'The latest launches to orbit, with rocket, mission and outcome.',needs:['launches'],
  definition:`class space_launch {
  @layer data
  @means "One launch attempt to orbit. Its id is its Launch Library id."
  name: text, required, searchable "Rocket and mission"
  date: date, indexed "When it lifted off (UTC)"
  status: text, indexed "How it went: Success, Failure, Partial Failure …"
  provider: text, indexed "Who launched it"
  rocket: text, searchable "The rocket"
  mission: text, searchable "The mission"
  orbit: text "The orbit it aimed for"
  pad: text "The pad it left from"
  country: text, indexed "The country of the pad, ISO 3166-1 alpha-3"
}`,
  feeds:[{id:'space-launch-list',source:'launches',operation:'launches',params:{when:'previous',count:100},key:'id',every:'1d',note:'The 100 latest launches.'}]},
 {id:'satellite',title:'Satellites',means:'Payloads now in orbit around the Earth.',needs:['celestrak'],
  definition:`class satellite {
  @layer data
  @means "A payload in orbit, as the satellite catalogue lists it. Its id is its NORAD catalogue number."
  name: text, required, searchable "Its name"
  designator: text, indexed "International designator: launch year, launch number and piece"
  status: text, indexed "Operational status code (+ operational, - not)"
  owner: text, indexed "Owner code (US, PRC, CIS …)"
  launched: date "When it was launched"
  site: text "Launch site code"
  period_min: number "Time of one orbit, minutes"
  inclination: number "Inclination of the orbit, degrees"
  apogee_km: number "Highest point of the orbit, kilometres"
  perigee_km: number "Lowest point of the orbit, kilometres"
}`,
  feeds:[{id:'satellite-list',source:'celestrak',operation:'objects',params:{type:'PAY',active:true,count:20000},key:'norad',
   map:{designator:'intlId',period_min:'periodMin',apogee_km:'apogeeKm',perigee_km:'perigeeKm'},every:'7d',note:'Payloads still in orbit, up to 20,000 of them.'}]},
 {id:'star',title:'Stars',means:'The stars one can see without a telescope.',needs:['hyg_stars'],
  definition:`class star {
  @layer data
  @means "A star of apparent magnitude 6.5 or brighter. Its id is its number in the HYG database."
  name: text, searchable "Its proper name, when it has one"
  bayer: text, searchable "Bayer designation"
  constellation: text, indexed "Constellation, abbreviated"
  magnitude: number "Apparent visual magnitude (lower is brighter)"
  abs_magnitude: number "Absolute magnitude"
  distance_ly: number "Distance, light years"
  spectral_type: text, indexed "Spectral type"
  color_index: number "B-V colour index"
  ra: number "Right ascension, hours"
  dec: number "Declination, degrees"
  hip: text "Hipparcos number"
  hd: text "Henry Draper number"
}`,
  feeds:[{id:'star-list',source:'hyg_stars',operation:'stars',params:{maxMagnitude:6.5,order:'brightest',count:10000},key:'id',
   map:{abs_magnitude:'absMagnitude',distance_ly:'distanceLy',spectral_type:'spectralType',color_index:'colorIndex'},every:'180d'}]},
 {id:'drug',title:'Drugs',also:'drugs medicines pharmaceuticals 药品 药物',means:'Approved drugs of the world, with the year of first approval and what kind of molecule each is.',needs:['chembl'],
  definition:`class drug {
  @layer data
  @means "An approved drug. Its id is its ChEMBL id."
  name: text, required, searchable "Its preferred name"
  kind: text, indexed "Kind of molecule: Small molecule, Antibody, Protein …"
  first_approval: number, indexed "The year it was first approved"
  atc_codes: text "ATC codes"
  atc_group: text, indexed "ATC anatomical main group of the first code"
  routes: text "How it is given: oral, parenteral, topical"
  first_in_class: flag "The first of its class"
  boxed_warning: flag "Carries a boxed warning"
  withdrawn: flag "Withdrawn somewhere"
  natural_product: flag "A natural product or derived from one"
  formula: text "Molecular formula"
  molecular_weight: number "Molecular weight"
  address: text "Its ChEMBL page"
}`,
  feeds:[{id:'drug-list',source:'chembl',operation:'drugs',params:{order:'name',count:4500},key:'chemblId',
   map:{name:'drug',kind:'type',first_approval:'firstApproval',atc_codes:'atcCodes',atc_group:'atcGroup',first_in_class:'firstInClass',boxed_warning:'blackBoxWarning',natural_product:'naturalProduct',molecular_weight:'molecularWeight',address:'url'},every:'90d'}]},
 {id:'bank',title:'Banks',also:'banks financial institutions 银行',means:'The insured banks and savings institutions of the United States, with their latest figures.',needs:['fdic'],
  definition:`class bank {
  @layer data
  @means "A bank or savings institution insured by the FDIC. Its id is its FDIC certificate number."
  name: text, required, searchable "Its name"
  state: text, indexed "The state of its head office, two letters"
  assets_usd: number "Total assets, US dollars"
  deposits_usd: number "Total deposits, US dollars"
  net_income_usd: number "Net income of the year so far, US dollars"
  offices: number "How many offices it has"
  established: text "When it was established (month/day/year)"
  reported: text "The date of these figures"
}`,
  feeds:[{id:'bank-list',source:'fdic',operation:'institutions',params:{count:6000},key:'CERT',
   map:{name:'NAME',state:'STALP',assets_usd:'ASSET',deposits_usd:'DEP',net_income_usd:'NETINC',offices:'OFFICES',established:'ESTYMD',reported:'REPDTE'},every:'30d',note:'Active institutions, largest first.'}]},
 {id:'charity',title:'Charities',also:'charities nonprofits 慈善',means:'The largest registered charities of England and Wales, with income and spending.',needs:['uk_charities'],
  definition:`class charity {
  @layer data
  @means "A charity on the register of England and Wales. Its id is its registered charity number."
  name: text, required, searchable "Its name"
  status: text, indexed "Registered or Removed"
  kind: text, indexed "Kind of charity: charitable company, CIO, trust …"
  registered: date "When it was registered"
  income_gbp: number "Latest yearly income, pounds"
  spending_gbp: number "Latest yearly spending, pounds"
  year_end: date "The end of the year those figures are for"
  company_number: text "Its Companies House number"
  website: text "Its website"
  activities: text, searchable "What it does, in its own words"
}`,
  feeds:[{id:'charity-list',source:'uk_charities',operation:'charities',params:{count:10000},key:'number',
   map:{kind:'type',income_gbp:'incomeGbp',spending_gbp:'expenditureGbp',year_end:'yearEnd',company_number:'companyNumber',website:'web'},every:'30d',note:'The 10,000 with the largest income.'}]},
 {id:'nonprofit',title:'Nonprofits',means:'The largest tax-exempt organisations of the United States, with the figures of their latest return.',needs:['irs_eo'],
  definition:`class nonprofit {
  @layer data
  @means "An organisation the IRS recognises as tax-exempt. Its id is its employer identification number."
  name: text, required, searchable "Its name"
  city: text, searchable "City"
  state: text, indexed "State, two letters"
  subsection: text, indexed "Subsection of section 501(c) it is exempt under"
  ntee: text, indexed "NTEE code of what it does"
  ruling: text "The year its exemption was granted"
  tax_period: text "The period of its latest return, year and month"
  revenue_usd: number "Revenue, US dollars"
  assets_usd: number "Total assets, US dollars"
  income_usd: number "Gross income, US dollars"
}`,
  feeds:[{id:'nonprofit-list',source:'irs_eo',operation:'organizations',params:{by:'revenue',count:10000},key:'ein',
   map:{tax_period:'taxPeriod',revenue_usd:'revenueUsd',assets_usd:'assetsUsd',income_usd:'incomeUsd'},every:'30d',note:'The 10,000 with the largest revenue.'}]},
 {id:'film',title:'Films',also:'films movies cinema 电影',means:'Feature films many people have rated.',needs:['imdb'],
  definition:`class film {
  @layer data
  @means "A feature film with at least 10,000 votes on IMDb. Its id is its IMDb title id."
  title: text, required, searchable "Its title"
  original_title: text, searchable "Its title in the original language"
  year: number, indexed "The year it came out"
  runtime_minutes: number "How long it runs, minutes"
  genres: list "Up to three genres"
  rating: number "IMDb users' rating, 1 to 10"
  votes: number "How many users voted"
}`,
  feeds:[{id:'film-list',source:'imdb',operation:'ratings',params:{types:['movie'],minVotes:10000,sort:'votes',count:20000},key:'imdb',
   map:{original_title:'originalTitle',year:'startYear',runtime_minutes:'runtimeMinutes'},every:'30d'}]},
 {id:'tv_show',title:'TV shows',also:'tv shows series television 电视剧',means:'The most followed television shows.',needs:['tvmaze'],
  definition:`class tv_show {
  @layer data
  @means "A television show. Its id is its TVmaze id."
  name: text, required, searchable "Its name"
  kind: text, indexed "Scripted, Animation, Reality …"
  premiered: date "When it was first aired"
  ended: date "When it was last aired, if it has ended"
  rating: number "TVmaze users' rating, 1 to 10"
  weight: number "How much it is followed, 0 to 100"
  network: text, indexed "The network or web channel that shows it"
  country: text, indexed "The country of the network, ISO 3166-1 alpha-2"
  imdb: text "Its IMDb id"
}`,
  feeds:[{id:'tv-show-list',source:'tvmaze',operation:'shows',params:{count:5000},key:'tvmaze',map:{kind:'type'},every:'30d',note:'The 5,000 most followed.'}]},
 {id:'legislator',title:'Legislators',means:'The sitting members of the United States Congress.',needs:['congress_legislators'],
  definition:`class legislator {
  @layer data
  @means "A sitting member of the US Congress. Its id is the member's Bioguide id."
  name: text, required, searchable "Their name"
  chamber: text, indexed "House or Senate"
  state: text, indexed "The state they sit for"
  district: number "The district, for a member of the House"
  party: text, indexed "Party"
  birthday: date "Date of birth"
  gender: text "Gender"
  first_took_office: date "When they first took office"
  term_ends: date "When the current term ends"
  years_served: number "Years in Congress"
  terms: number "How many terms"
  website: text "Official website"
  wikipedia: text "Title of their Wikipedia article"
}`,
  feeds:[{id:'legislator-list',source:'congress_legislators',operation:'current',params:{by:'name',count:600},key:'bioguideId',
   map:{first_took_office:'firstTook',term_ends:'lastTermEnds',years_served:'yearsServed'},every:'7d'}]},
 {id:'ski_area',title:'Ski areas',means:'The largest ski areas of the world, with runs, lifts and elevation.',needs:['openskimap'],
  definition:`class ski_area {
  @layer data
  @means "A ski area in operation. Its id is its OpenSkiMap id."
  name: text, required, searchable "Its name"
  country: text, indexed "The country it is in"
  region: text, indexed "Region or state"
  status: text "operating, abandoned or disused"
  runs: number "Downhill runs"
  run_km: number "Length of the downhill runs, kilometres"
  lifts: number "Lifts"
  top_m: number "Highest point of runs and lifts, metres"
  bottom_m: number "Lowest point, metres"
  vertical_m: number "Vertical drop, metres"
  snowmaking_km: number "Runs with snowmaking, kilometres"
  nordic_km: number "Nordic trails, kilometres"
  website: text "Its website"
  lat: number "Latitude, degrees"
  lon: number "Longitude, degrees"
}`,
  feeds:[{id:'ski-area-list',source:'openskimap',operation:'areas',params:{by:'runKm',count:1000},key:'id',
   map:{name:'skiArea',runs:'downhillRuns',run_km:'downhillKm',top_m:'topM',bottom_m:'bottomM',vertical_m:'verticalM',snowmaking_km:'snowmakingKm',nordic_km:'nordicKm'},every:'30d',note:'The 1,000 with the most kilometres of runs.'}]},
 {id:'wildfire',title:'Wildfires',also:'wildfires fires 山火 火灾',means:'The largest wildland fires of the United States since 2014.',needs:['nifc_wildfires'],
  definition:`class wildfire {
  @layer data
  @means "A wildland fire reported in the United States. Its id is its unique fire identifier."
  name: text, required, searchable "The name of the incident"
  acres: number "Its size, final or latest, acres"
  state: text, indexed "The state it started in"
  county: text, searchable "The county it started in"
  discovered: date, indexed "When it was discovered"
  contained: date "When it was contained"
  cause: text, indexed "Human, Natural, Undetermined or Unknown"
  estimated_cost: number "Estimated cost so far, US dollars"
  personnel: number "People assigned to it, latest count"
  lat: number "Latitude of where it started, degrees"
  lon: number "Longitude of where it started, degrees"
}`,
  feeds:[{id:'wildfire-list',source:'nifc_wildfires',operation:'largest',params:{count:2000},key:'fireId',map:{name:'fire',estimated_cost:'estimatedCost'},every:'1d',note:'The 2,000 largest.'}]},
 {id:'tropical_cyclone',title:'Tropical cyclones',means:'Hurricanes, typhoons and cyclones since 1980, strongest first.',needs:['ibtracs'],
  definition:`class tropical_cyclone {
  @layer data
  @means "A tropical cyclone. Its id is its IBTrACS storm id."
  name: text, searchable "Its name, when it was given one"
  season: number, indexed "The season (year) it belongs to"
  basin: text, indexed "The basin it formed in: NA, EP, WP, NI, SI, SP or SA"
  max_wind_kt: number "Peak one-minute sustained wind, knots"
  min_pressure_mb: number "Lowest central pressure, millibars"
  category: number, indexed "Peak Saffir-Simpson category, 1 to 5"
  started: date "First record of it"
  ended: date "Last record of it"
  made_landfall: flag "Its track touched land"
}`,
  feeds:[{id:'tropical-cyclone-list',source:'ibtracs',operation:'storms',params:{by:'wind',count:5000},key:'sid',
   map:{name:'storm',max_wind_kt:'maxWindKt',min_pressure_mb:'minPressureMb',category:'saffirSimpson',started:'start',ended:'end',made_landfall:'madeLandfall'},every:'7d'}]},
 {id:'glacier',title:'Glaciers',means:'Glaciers whose mass balance is measured, and how much they lose or gain.',needs:['wgms_glaciers'],
  definition:`class glacier {
  @layer data
  @means "A glacier with measured mass balance. Its id is its World Glacier Monitoring Service id."
  name: text, required, searchable "Its name"
  country: text, indexed "The country it is in"
  region: text, indexed "Glacier region"
  years_measured: number "Years with a measured balance in the last ten"
  mean_balance_mwe: number "Mean yearly mass balance over those years, metres of water equivalent"
  total_balance_mwe: number "Sum of the yearly balances over those years, metres of water equivalent"
  latest_year: number "The latest year measured"
  latest_balance_mwe: number "The balance of that year, metres of water equivalent"
  lat: number "Latitude, degrees"
  lon: number "Longitude, degrees"
}`,
  feeds:[{id:'glacier-list',source:'wgms_glaciers',operation:'glaciers',params:{count:600},key:'wgmsId',
   map:{name:'glacier',years_measured:'yearsMeasured',mean_balance_mwe:'meanAnnualBalanceMwe',total_balance_mwe:'cumulativeBalanceMwe',latest_year:'latestYear',latest_balance_mwe:'latestBalanceMwe',lat:'latitude',lon:'longitude'},every:'90d'}]},
 {id:'sanctioned_party',title:'Sanctioned parties',means:'People, organisations, vessels and aircraft under United States sanctions.',needs:['ofac_sdn'],
  definition:`class sanctioned_party {
  @layer data
  @means "An entry on the US Treasury's list of specially designated nationals. Its id is the entry's number there."
  name: text, required, searchable "Its name"
  kind: text, indexed "entity, individual, vessel or aircraft"
  programs: text, indexed "The sanctions programs it is listed under"
  countries: text, indexed "The countries of its addresses"
  nationality: text "Nationality, for a person"
  vessel_flag: text "Flag, for a vessel"
  vessel_type: text "Kind of vessel"
  address: text "Its record at the Treasury"
}`,
  feeds:[{id:'sanctioned-party-list',source:'ofac_sdn',operation:'search',params:{count:2000},key:'entryId',map:{kind:'type',vessel_flag:'vesselFlag',vessel_type:'vesselType',address:'url'},every:'7d',note:'Up to 2,000 entries at a time.'}]},
 {id:'dam',title:'Dams',means:'The tallest dams of the United States, with what they are for and how they stand.',needs:['nid_dams'],
  definition:`class dam {
  @layer data
  @means "A dam in the US National Inventory of Dams. Its id is its inventory id."
  name: text, required, searchable "Its name"
  state: text, indexed "State"
  county: text "County"
  river: text, searchable "The river or stream it stands on"
  owner: text, searchable "Who owns it"
  owner_type: text "Kind of owner"
  purpose: text, indexed "What it is mainly for"
  kind: text "How it is built: earth, gravity, arch …"
  height_ft: number "Height, feet"
  length_ft: number "Length of the crest, feet"
  storage_acre_ft: number "Storage, acre-feet"
  surface_acres: number "Surface of the reservoir, acres"
  year_completed: number "The year it was completed"
  hazard: text, indexed "What would be at stake if it failed: High, Significant or Low (not its condition)"
  condition: text "How its condition was last assessed"
  lat: number "Latitude, degrees"
  lon: number "Longitude, degrees"
}`,
  feeds:[{id:'dam-list',source:'nid_dams',operation:'dams',params:{by:'height',count:5000},key:'nidId',
   map:{name:'dam',owner_type:'ownerType',kind:'damType',height_ft:'heightFt',length_ft:'lengthFt',storage_acre_ft:'storageAcreFt',surface_acres:'surfaceAcres',year_completed:'yearCompleted'},every:'90d',note:'The 5,000 tallest.'}]},
 {id:'brewery',title:'Breweries',means:'Breweries, mostly of the United States, with where they are.',needs:['openbrewerydb'],
  definition:`class brewery {
  @layer data
  @means "A brewery. Its id is its Open Brewery DB id."
  name: text, required, searchable "Its name"
  kind: text, indexed "micro, brewpub, regional, large …"
  city: text, searchable "City"
  state: text, indexed "State or province"
  country: text, indexed "Country"
  website: text "Its website"
  lat: number "Latitude, degrees"
  lon: number "Longitude, degrees"
}`,
  feeds:[{id:'brewery-list',source:'openbrewerydb',operation:'breweries',params:{count:2000},key:'id',map:{kind:'type'},every:'90d'}]},
 {id:'vulnerability',title:'Exploited vulnerabilities',also:'vulnerabilities cve security 漏洞',means:'Software vulnerabilities known to have been used in attacks.',needs:['cisa_kev'],
  definition:`class vulnerability {
  @layer data
  @means "A software vulnerability that has been exploited, as CISA lists it. Its id is its CVE id."
  name: text, required, searchable "What the vulnerability is"
  vendor: text, indexed "Who makes the product"
  product: text, searchable "The product it is in"
  added: date, indexed "When it was added to the catalogue"
  due: date "When US federal agencies must have fixed it"
  ransomware: text, indexed "Whether it is known to be used in ransomware"
  weaknesses: text "The kinds of weakness (CWE ids)"
}`,
  feeds:[{id:'vulnerability-list',source:'cisa_kev',operation:'vulnerabilities',params:{count:5000},key:'cve',map:{weaknesses:'cwes'},every:'1d'}]},
 {id:'mine',title:'Mines',means:'Active mines, quarries and mills of the United States, largest by people employed.',needs:['msha_mines'],
  definition:`class mine {
  @layer data
  @means "A mine, quarry or mill under the US Mine Safety and Health Administration. Its id is its MSHA mine id."
  name: text, required, searchable "Its name"
  kind: text, indexed "Coal or metal/nonmetal"
  setting: text "Surface, underground or facility"
  status: text "Whether it is worked now"
  controller: text, searchable "The company that controls it"
  operator: text, searchable "Who operates it"
  state: text, indexed "State, two letters"
  county: text "County"
  commodity: text, indexed "What it mainly produces"
  employees: number "People employed, as last reported"
  lat: number "Latitude, degrees"
  lon: number "Longitude, degrees"
}`,
  feeds:[{id:'mine-list',source:'msha_mines',operation:'mines',params:{count:5000},key:'mineId',map:{name:'mine',kind:'type'},every:'30d',note:'The 5,000 active mines with the most employees.'}]},
 {id:'university',title:'Universities',also:'universities colleges schools 大学 高校',means:'Universities and colleges of the world.',needs:['ror'],
  definition:`class university {
  @layer data
  @means "A university, college or other place of education that does research. Its id is its Research Organization Registry id."
  name: text, required, searchable "Its name"
  country: text, indexed "The country it is in, ISO 3166-1 alpha-2"
  city: text, searchable "City"
  region: text, indexed "Region or state"
  established: number "The year it was founded"
  website: text "Its website"
  wikidata: text "Its Wikidata id"
}`,
  feeds:[{id:'university-list',source:'ror',operation:'organizations',params:{type:'education',count:1000},key:'ror',every:'90d',note:'Up to 1,000 at a time.'}]},
 {id:'clinical_trial',title:'Clinical trials',also:'clinical trials studies 临床试验',means:'Clinical studies that are taking in participants now.',needs:['clinicaltrials'],
  definition:`class clinical_trial {
  @layer data
  @means "A clinical study registered at ClinicalTrials.gov. Its id is its NCT number."
  title: text, required, searchable "Its short title"
  status: text, indexed "Where it stands: RECRUITING, COMPLETED …"
  started: date "When it started"
  completion: date "When it ended or is expected to end"
  sponsor: text, searchable "Who leads it"
  sponsor_kind: text, indexed "INDUSTRY, NIH, OTHER …"
  phases: text, indexed "Its phases"
  kind: text "INTERVENTIONAL or OBSERVATIONAL"
  enrolment: number "People enrolled, or expected"
  conditions: text, searchable "The conditions studied"
  interventions: text, searchable "What is given or done"
  countries: text "The countries of its sites"
}`,
  feeds:[{id:'clinical-trial-list',source:'clinicaltrials',operation:'studies',params:{status:'RECRUITING',count:1000},key:'nct',map:{started:'start',sponsor_kind:'sponsorClass',kind:'type'},every:'7d',note:'Up to 1,000 recruiting studies at a time.'}]},
 {id:'disaster_declaration',title:'Disaster declarations',means:'Disasters and emergencies declared by the President of the United States since 1953.',needs:['fema_disasters'],
  definition:`class disaster_declaration {
  @layer data
  @means "A federal disaster, emergency or fire-management declaration. Its id is its FEMA disaster number."
  name: text, required, searchable "The title of the declaration"
  state: text, indexed "State or territory, two letters"
  kind: text, indexed "Major Disaster, Emergency or Fire Management"
  incident: text, indexed "What happened: Hurricane, Flood, Fire …"
  declared: date "When it was declared"
  began: date "When the incident began"
  ended: date "When the incident ended"
  households_approved: number "Households approved for help"
  individual_assistance_usd: number "Money approved for people and households, US dollars"
  public_assistance_usd: number "Money committed to rebuilding what is public, US dollars"
  hazard_mitigation_usd: number "Money committed to lessening later harm, US dollars"
  total_assistance_usd: number "The three together, US dollars"
  address: text "Its page at FEMA"
}`,
  feeds:[{id:'disaster-declaration-list',source:'fema_disasters',operation:'disasters',params:{by:'date',count:6000},key:'disaster',
   map:{kind:'type',incident:'incidentType',began:'begin',ended:'end',households_approved:'householdsApproved',individual_assistance_usd:'individualAssistance',public_assistance_usd:'publicAssistance',hazard_mitigation_usd:'hazardMitigation',total_assistance_usd:'totalAssistance',address:'url'},every:'7d'}]},
 {id:'weather_station',title:'Weather stations',also:'weather stations climate 气象站',means:'Weather stations of the world with a record of daily observations.',needs:['meteostat'],
  definition:`class weather_station {
  @layer data
  @means "A weather station. Its id is its Meteostat station id."
  name: text, required, searchable "Its name"
  country: text, indexed "The country it is in, ISO 3166-1 alpha-2"
  region: text, indexed "Region or state code"
  wmo: text "World Meteorological Organization id"
  icao: text "ICAO code of the airport it stands at"
  elevation_m: number "Elevation, metres"
  daily_from: date "The first day on record"
  daily_to: date "The last day on record"
  lat: number "Latitude, degrees"
  lon: number "Longitude, degrees"
}`,
  feeds:[{id:'weather-station-list',source:'meteostat',operation:'stations',params:{count:5000},key:'id',map:{elevation_m:'elevationM',daily_from:'dailyFrom',daily_to:'dailyTo'},every:'90d',note:'Up to 5,000 at a time.'}]},
 {id:'chemical_element',title:'Chemical elements',means:'The 118 chemical elements with their properties.',needs:['pubchem'],
  definition:`class chemical_element {
  @layer data
  @means "A chemical element. Its id is its symbol."
  name: text, required, searchable "Its name"
  number: number, indexed "Atomic number"
  atomic_weight: number "Standard atomic weight"
  electron_configuration: text "Electron configuration"
  electronegativity: number "Electronegativity, Pauling scale"
  atomic_radius_pm: number "Atomic radius, picometres"
  ionization_energy_ev: number "First ionization energy, electronvolts"
  oxidation_states: text "Oxidation states"
  state: text, indexed "Solid, liquid or gas at standard conditions"
  melting_point_k: number "Melting point, kelvin"
  boiling_point_k: number "Boiling point, kelvin"
  density_g_cm3: number "Density, grams per cubic centimetre"
  block: text, indexed "Its group: Alkali metal, Noble gas …"
  discovered: text "The year it was discovered, or Ancient"
}`,
  feeds:[{id:'chemical-element-list',source:'pubchem',operation:'elements',key:'symbol',
   map:{atomic_weight:'atomicWeight',electron_configuration:'electronConfiguration',atomic_radius_pm:'atomicRadiusPm',ionization_energy_ev:'ionizationEnergyEv',oxidation_states:'oxidationStates',melting_point_k:'meltingPointK',boiling_point_k:'boilingPointK',density_g_cm3:'densityGcm3'},every:'180d'}]},
 {id:'product_recall',title:'Product recalls',also:'recalls safety unsafe products 召回',means:'Dangerous products other than food reported in the European Union in the last half year.',needs:['eu_safety_gate'],
  definition:`class product_recall {
  @layer data
  @means "An alert about a dangerous product on the EU's Safety Gate. Its id is the alert's case number."
  product: text, required, searchable "What kind of product it is"
  brand: text, searchable "Brand"
  name: text, searchable "The product's name"
  model: text "Type or model number"
  date: date, indexed "When the alert was published"
  category: text, indexed "Category of product"
  risk: text, indexed "The kind of risk"
  level: text, indexed "How serious the risk is"
  danger: text "What is dangerous about it and which rules it breaks"
  measures: text "What was done about it"
  notified_by: text "The country that reported it"
  origin: text, indexed "The country it was made in"
  address: text "The alert's page"
}`,
  feeds:[{id:'product-recall-list',source:'eu_safety_gate',operation:'search',params:{weeks:26,count:5000},key:'caseNumber',map:{risk:'riskType',notified_by:'notifyingCountry',address:'url'},every:'7d'}]},
 {id:'book',title:'Books',also:'books titles 图书 书籍',means:'The free e-books of Project Gutenberg that are read most.',needs:['gutendex'],
  definition:`class book {
  @layer data
  @means "A book in Project Gutenberg. Its id is its Gutenberg number."
  title: text, required, searchable "Its title"
  authors: text, searchable "Who wrote it (last name first)"
  author_born: number "The year its first author was born"
  languages: text, indexed "The languages it is in"
  subjects: text, searchable "Its subjects, as the Library of Congress names them"
  downloads_30d: number "Times it was downloaded in the last 30 days"
  address: text "Its page at Project Gutenberg"
}`,
  feeds:[{id:'book-list',source:'gutendex',operation:'books',params:{count:640},key:'gutenbergId',map:{author_born:'authorBorn',downloads_30d:'downloads30d',address:'url'},every:'30d',note:'The 640 most downloaded.'}]},
 {id:'protected_area',title:'Protected areas',means:'The national parks of the world.',needs:['wdpa'],
  definition:`class protected_area {
  @layer data
  @means "A protected area of land or sea. Its id is its number in the World Database on Protected Areas."
  name: text, required, searchable "Its name in English"
  designation: text, indexed "What it is designated as: National Park …"
  iucn_category: text, indexed "IUCN management category"
  area_km2: number "Area as reported, square kilometres"
  mapped_area_km2: number "Area worked out from its boundary, square kilometres"
  year: number, indexed "The year it got its present status"
  countries: text, indexed "The country it lies in, ISO 3166-1 alpha-3 (several separated by ;)"
}`,
  feeds:[{id:'protected-area-list',source:'wdpa',operation:'areas',params:{designation:'National Park',count:5000},key:'site_id',
   map:{name:'name_eng',designation:'desig_eng',iucn_category:'iucn_cat',area_km2:'rep_area',mapped_area_km2:'gis_area',year:'status_yr',countries:'iso3'},every:'90d',note:'Areas designated National Park, largest first.'}]},
 {id:'charging_station',title:'Charging stations',also:'ev chargers charging points 充电站 充电桩',means:'Public charging stations for electric vehicles in Germany, the most powerful first.',needs:['bnetza_charging'],
  definition:`class charging_station {
  @layer data
  @means "A public charging device for electric vehicles in Germany's register. Its id is the device's number there."
  operator: text, required, searchable "Who operates it"
  display_name: text, searchable "The name shown on the map"
  kind: text, indexed "normal or fast"
  points: number "Charging points"
  rated_kw: number "Rated power of the device, kilowatts"
  plugs: text "Kinds of plug"
  commissioned: date "When it was put into service"
  postcode: text "Postcode"
  city: text, searchable "City"
  district: text "District"
  state: text, indexed "Federal state"
  payment: text "How one can pay"
  opening_hours: text "When it is open"
  lat: number "Latitude, degrees"
  lon: number "Longitude, degrees"
}`,
  feeds:[{id:'charging-station-list',source:'bnetza_charging',operation:'search',params:{fast:true,order:'power',count:5000},key:'deviceId',map:{display_name:'displayName',kind:'type',rated_kw:'ratedKw',opening_hours:'openingHours'},every:'30d',note:'The 5,000 most powerful fast chargers.'}]},
 // What belongs to a user: filled only through that user's own connected accounts (one feed per account), and theirs
 // alone to read. Written from each platform's documentation; none has been run against a real account yet.
 {id:'order',title:'Orders',also:'orders sales purchases transactions ecommerce checkout 订单 销售 交易',means:'Orders of a user\'s own shops, from every shop platform they connected.',needs:['shopify','woocommerce','square','bigcommerce'],
  definition:`class order {
  @layer data
  @means "An order placed in a shop its user connected. It is named after the user, the platform and the order's id there."
  number: text, indexed "The order's number as the shop shows it"
  placed_at: date, indexed "When it was placed"
  status: text, indexed "Where it stands, in the platform's own words (paid, processing, completed, refunded …)"
  fulfillment: text "Whether it was sent, where the platform says so"
  currency: text "The currency of the amounts"
  total: number "What the buyer pays, all in"
  subtotal: number "The goods, before tax and shipping"
  tax: number "Tax charged"
  shipping: number "Shipping"
  discounts: number "Discounts taken off"
  items: number "How many things were ordered"
  customer_id: text, indexed "The buyer, by their id on the platform (empty for a guest)"
  customer_name: text, searchable "The buyer's name"
  customer_email: text, indexed "The buyer's e-mail address"
  city: text "City it goes to"
  country: text, indexed "Country it goes to"
  note: text "What the buyer wrote"
}`,
  feeds:[{id:'order-shopify',source:'shopify',operation:'orders',params:{count:10000},key:'id',map:{number:'name',placed_at:'created_at',status:'financial_status',fulfillment:'fulfillment_status'},every:'6h'},
   {id:'order-bigcommerce',source:'bigcommerce',operation:'orders',params:{count:10000},key:'id',map:{placed_at:'created_at',discounts:'discount',note:'customer_note'},every:'6h'},
   {id:'order-woocommerce',source:'woocommerce',operation:'orders',params:{count:10000},key:'id',map:{placed_at:'created_at',discounts:'discount',note:'customer_note'},every:'6h'},
   {id:'order-square',source:'square',operation:'orders',params:{count:10000},key:'id',map:{placed_at:'created_at',status:'state',fulfillment:'fulfillment_state',discounts:'discount'},every:'6h'}]},
 {id:'customer',title:'Customers',also:'customers clients buyers contacts subscribers crm 客户 顾客 联系人',means:'Customers and contacts of a user\'s own shops, payment accounts, customer lists and mailing lists.',needs:['shopify','woocommerce','stripe','square','hubspot','klaviyo','mailchimp','quickbooks','pipedrive','intercom','salesforce','bigcommerce'],
  definition:`class customer {
  @layer data
  @means "A customer of a business its user connected. Named after the user, the platform and the customer's id there."
  name: text, searchable "Their name"
  email: text, indexed "Their e-mail address"
  phone: text "Their telephone number"
  city: text "The city they live in"
  country: text, indexed "Country"
  orders: number "How many orders they placed, where the platform counts them"
  spent: number "What they have spent, where the platform counts it"
  currency: text "The currency of spent"
  since: date "Since when they are a customer"
}`,
  feeds:[{id:'customer-shopify',source:'shopify',operation:'customers',params:{count:10000},key:'id',map:{spent:'amount_spent',since:'created_at'},every:'1d'},
   {id:'customer-bigcommerce',source:'bigcommerce',operation:'customers',params:{count:10000},key:'id',map:{since:'created_at'},every:'1d'},
   {id:'customer-woocommerce',source:'woocommerce',operation:'customers',params:{count:10000},key:'id',map:{since:'created_at'},every:'1d'},
   {id:'customer-stripe',source:'stripe',operation:'customers',params:{count:10000},key:'id',map:{since:'created'},every:'1d'},
   {id:'customer-square',source:'square',operation:'customers',params:{count:10000},key:'id',map:{since:'created_at'},every:'1d'},
   {id:'customer-pipedrive',source:'pipedrive',operation:'persons',params:{count:50000},key:'id',map:{since:'created_at'},every:'1d',note:'The persons of the sales account, whether or not they have bought.'},
   {id:'customer-intercom',source:'intercom',operation:'contacts',params:{count:50000},key:'id',every:'1d',note:'The users and leads of the workspace, whether or not they have bought.'},
   {id:'customer-salesforce',source:'salesforce',operation:'contacts',params:{count:50000},key:'id',map:{since:'created_at'},every:'1d',note:'The contacts of the CRM — people at accounts — whether or not they have bought. Leads are not among them.'},
   {id:'customer-hubspot',source:'hubspot',operation:'contacts',params:{count:50000},key:'id',map:{since:'created_at'},every:'1d',note:'The contacts of the CRM, whether or not they have bought.'},
   {id:'customer-klaviyo',source:'klaviyo',operation:'profiles',params:{count:50000},key:'id',map:{since:'created_at'},every:'1d',note:'Every profile the account knows, whether or not they have bought.'},
   {id:'customer-mailchimp',source:'mailchimp',operation:'members',params:{count:50000},key:'id',map:{since:'opted_in_at'},every:'1d',note:'The members of every audience; a person on several is one customer.'},
   {id:'customer-quickbooks',source:'quickbooks',operation:'customers',params:{count:50000},key:'id',map:{since:'created_at'},every:'1d',note:'The active customers of the books.'}]},
 {id:'product',title:'Products',also:'products goods items catalog sku inventory merchandise 商品 产品 货品 库存',means:'What a user\'s own shops sell.',needs:['shopify','woocommerce','stripe','square','bigcommerce'],
  definition:`class product {
  @layer data
  @means "A product a user's shop sells. Named after the user, the platform and the product's id there."
  name: text, required, searchable "Its name"
  status: text, indexed "Whether it is on sale, in the platform's own words"
  kind: text, indexed "The kind of product, as the shop sorts it"
  price: number "Its price (the lowest, where it has several)"
  currency: text "The currency of the price"
  stock: number "How many are in stock, where the platform counts them"
  address: text "Its page in the shop"
  listed_at: date "When it was added"
}`,
  feeds:[{id:'product-shopify',source:'shopify',operation:'products',params:{count:10000},key:'id',map:{name:'title',kind:'product_type',price:'price_min',stock:'total_inventory',address:'url',listed_at:'created_at'},every:'1d'},
   {id:'product-bigcommerce',source:'bigcommerce',operation:'products',params:{count:10000},key:'id',map:{kind:'type',stock:'stock_quantity',address:'url',listed_at:'created_at'},every:'1d'},
   {id:'product-woocommerce',source:'woocommerce',operation:'products',params:{count:10000},key:'id',map:{kind:'type',stock:'stock_quantity',address:'url',listed_at:'created_at'},every:'1d'},
   {id:'product-stripe',source:'stripe',operation:'products',params:{count:10000},key:'id',map:{address:'url',listed_at:'created',kind:'price_type'},every:'1d'},
   {id:'product-square',source:'square',operation:'catalog_items',params:{count:10000},key:'id',map:{address:'url',listed_at:'created_at'},every:'1d'}]},
 {id:'payment',title:'Payments',also:'payments charges receipts collections 支付 收款 付款',means:'Payments a user\'s own payment accounts took.',needs:['stripe','square','paypal'],
  definition:`class payment {
  @layer data
  @means "A payment taken through a payment account its user connected. Named after the user, the platform and the payment's id there."
  made_at: date, indexed "When it was made"
  amount: number "What was charged"
  refunded: number "What was given back"
  customer_name: text, searchable "Who paid"
  currency: text "The currency of the amounts"
  status: text, indexed "Where it stands, in the platform's own words (succeeded, completed, pending, failed …)"
  customer_id: text, indexed "Who paid, by their id on the platform (empty where the platform names none)"
  customer_email: text, indexed "Their e-mail address"
  country: text "The country of the card or account"
  paid_by: text "How it was paid (card, bank transfer …)"
  description: text, searchable "What it was for"
  failure: text "Why it failed, when it did"
}`,
  feeds:[{id:'payment-stripe',source:'stripe',operation:'charges',params:{count:10000},key:'id',map:{made_at:'created',refunded:'amount_refunded',paid_by:'payment_method_type',failure:'failure_message'},every:'6h'},
   {id:'payment-square',source:'square',operation:'payments',params:{count:10000},key:'id',map:{made_at:'created_at',amount:'total',description:'note'},every:'6h',note:'The last year of payments, tips included in the amount.'},
   {id:'payment-paypal',source:'paypal',operation:'transactions',params:{received:true,days:365,count:10000},key:'id',map:{customer_id:'payer_id',customer_name:'payer_name',customer_email:'payer_email',description:'subject'},every:'1d',note:'Payments received over the last year: fees, refunds and withdrawals are left out.'}]},
 {id:'company',title:'Companies',also:'companies accounts organizations firms b2b crm 公司 企业 客户公司',means:'The companies a user\'s own business deals with, from the customer lists they connected.',needs:['hubspot','salesforce','pipedrive'],
  definition:`class company {
  @layer data
  @means "A company in a customer list its user connected. Named after the user, the platform and the company's id there."
  name: text, searchable "Its name"
  domain: text, indexed "The domain of its website"
  website: text "Its website"
  industry: text, indexed "Its trade, in the platform's own words"
  kind: text, indexed "What it is to the business (prospect, partner, vendor …)"
  phone: text "Its telephone number"
  city: text "The city it is in"
  country: text, indexed "Country"
  employees: number "How many people work there"
  annual_revenue: number "What it turns over in a year, in the account's currency"
  stage: text, indexed "Where it stands with the business (lead, opportunity, customer …)"
  since: date "Since when it is on the list"
}`,
  feeds:[{id:'company-hubspot',source:'hubspot',operation:'companies',params:{count:50000},key:'id',map:{stage:'lifecycle_stage',since:'created_at'},every:'1d'},
   {id:'company-pipedrive',source:'pipedrive',operation:'organizations',params:{count:50000},key:'id',map:{since:'created_at'},every:'1d'},
   {id:'company-salesforce',source:'salesforce',operation:'accounts',params:{count:50000},key:'id',map:{kind:'type',since:'created_at'},every:'1d'}]},
 {id:'deal',title:'Deals',also:'deals opportunities pipeline sales crm 商机 销售机会 交易',means:'What a user\'s own business is trying to sell, or has sold, from the customer lists they connected.',needs:['hubspot','salesforce','pipedrive'],
  definition:`class deal {
  @layer data
  @means "A deal in a customer list its user connected: one sale being worked on, won or lost. Named after the user, the platform and the deal's id there."
  name: text, searchable "What the deal is called"
  amount: number "What it is worth"
  currency: text "The currency of the amount"
  stage: text, indexed "The step it is at, as the platform names it"
  pipeline: text, indexed "The line of steps it moves along"
  kind: text "New business or business with an existing customer"
  closes_at: date, indexed "When it closed, or is expected to"
  closed: flag "It is over, won or lost"
  won: flag "It was won"
  probability: number "The chance of winning its step carries, 0 to 1"
  since: date "When it was opened"
}`,
  feeds:[{id:'deal-hubspot',source:'hubspot',operation:'deals',params:{count:50000},key:'id',map:{closes_at:'close_date',since:'created_at'},every:'1d'},
   {id:'deal-pipedrive',source:'pipedrive',operation:'deals',params:{count:50000},key:'id',map:{closes_at:'close_date',since:'created_at'},every:'1d',note:'Archived deals are not read.'},
   {id:'deal-salesforce',source:'salesforce',operation:'opportunities',params:{count:50000},key:'id',map:{closes_at:'close_date',since:'created_at',kind:'type'},every:'1d'}]},
 {id:'subscription',title:'Subscriptions',also:'subscriptions recurring plans mrr saas memberships 订阅 会员 续费',means:'Who pays a user\'s own business again and again, how much, since when and until when, from the payment accounts they connected.',needs:['stripe','chargebee'],
  definition:`class subscription {
  @layer data
  @means "A subscription in a payment account its user connected: one customer paying for one plan, period after period. Named after the user, the platform and the subscription's id there."
  customer_id: text, indexed "Who pays, by their id on the platform"
  status: text, indexed "Where it stands (active, trialing, past_due, canceled …)"
  amount: number "What one period costs, before discounts and tax"
  monthly_amount: number "What it comes to in a month"
  currency: text, indexed "The currency of the amounts"
  interval: text, indexed "How often it is billed: day, week, month or year"
  product_id: text, indexed "What is subscribed to, by its id on the platform"
  quantity: number "How many of it"
  since: date, indexed "When it started"
  ended_at: date "When it ended (empty while it runs)"
  cancel_at: date "When it is set to end"
  trial_end: date "When its free trial ends"
}`,
  feeds:[{id:'subscription-chargebee',source:'chargebee',operation:'subscriptions',params:{count:50000},key:'id',map:{since:'started_at'},every:'1d',note:'The 50,000 latest changed, cancelled ones too.'},
   {id:'subscription-stripe',source:'stripe',operation:'subscriptions',params:{status:'all',count:10000},key:'id',map:{since:'start_date'},every:'1d'}]},
 {id:'money_movement',title:'Money in and out',also:'cash flow bank transactions ledger cash money in out balance 现金流 流水 资金 收支',means:'Every movement of money on the payment and bank accounts a user connected: what came in, what went out, the fees.',needs:['stripe','paypal','xero'],
  definition:`class money_movement {
  @layer data
  @means "One movement of money on a payment account its user connected: a payment received, a refund, a fee, a payout. Named after the user, the platform and the movement's id there."
  on: date, indexed "When it happened"
  amount: number "The amount: money in above zero, money out below"
  fee: number "The platform's fee on it"
  kind: text, indexed "What sort of movement, as the platform names it (charge, refund, payout, fee …)"
  currency: text, indexed "The currency of the amounts"
  status: text, indexed "Where it stands"
  description: text, searchable "What it was for"
}`,
  feeds:[{id:'money-movement-stripe',source:'stripe',operation:'balance_transactions',params:{count:10000},key:'id',map:{on:'created',kind:'type'},every:'1d'},
   {id:'money-movement-paypal',source:'paypal',operation:'transactions',params:{days:365,count:50000},key:'id',map:{on:'made_at',kind:'event_code',description:'subject'},every:'1d'},
   {id:'money-movement-xero',source:'xero',operation:'bank_transactions',params:{count:50000},key:'id',map:{on:'date',kind:'type',description:'reference'},every:'1d',note:'Money spent and received on the bank accounts outside invoices.'}]},
 {id:'support_ticket',title:'Support tickets',also:'tickets cases helpdesk help desk customer support service requests 工单 客服 售后',means:'What customers asked a user\'s own business for help with, and how fast each was dealt with, from the help desks they connected.',needs:['zendesk','salesforce','freshdesk','intercom','gorgias','hubspot'],
  definition:`class support_ticket {
  @layer data
  @means "A request for help in a help desk its user connected: a ticket or a case. Named after the user, the platform and the ticket's id there."
  subject: text, searchable "What it is about, in a line"
  description: text, searchable "What was asked, as first written"
  status: text, indexed "Where it stands, as the platform names it (new, open, pending, solved, closed …)"
  priority: text, indexed "How urgent it was marked"
  kind: text, indexed "What sort of request (question, incident, problem, task …)"
  channel: text, indexed "How it came: email, web, phone, chat"
  requester_id: text, indexed "Who asked, by their id on the platform"
  assignee_id: text, indexed "Who has it, by their id on the platform"
  organization_id: text, indexed "The organization of the one who asked"
  tags: text "Its tags, comma-separated"
  satisfaction: text, indexed "What the one who asked said afterwards (good, bad, offered …)"
  closed: flag "It is done"
  since: date, indexed "When it came"
  changed_at: date "When it last changed there"
  solved_at: date "When it was solved"
  first_reply_minutes: number "Minutes until an agent first replied, by the clock"
  resolution_minutes: number "Minutes until it was solved for the last time, by the clock"
  resolution_business_minutes: number "The same, counting business hours only"
  replies: number "Public replies by agents"
  reopens: number "Times it was opened again after it was solved"
  url: text "Its page on the platform"
}`,
  feeds:[{id:'support-ticket-gorgias',source:'gorgias',operation:'tickets',params:{count:30000},key:'id',map:{since:'created_at',changed_at:'updated_at',solved_at:'closed_at',replies:'messages'},every:'1d',note:'The 30,000 tickets last changed, spam among them; replies counts every message, the customer\'s too.'},
   {id:'support-ticket-freshdesk',source:'freshdesk',operation:'tickets',params:{count:30000},key:'id',map:{kind:'type',since:'created_at',changed_at:'updated_at'},every:'1d',note:'The tickets changed in the last two years, 30,000 at most.'},
   {id:'support-ticket-intercom',source:'intercom',operation:'conversations',params:{count:50000},key:'id',map:{status:'state',satisfaction:'rating',since:'created_at',changed_at:'updated_at',solved_at:'closed_at',url:'page_url'},every:'1d',note:'The conversations of the workspace, each with its first message; the rating is 1 to 5.'},
   {id:'support-ticket-hubspot',source:'hubspot',operation:'tickets',params:{count:50000},key:'id',map:{status:'stage',since:'created_at',changed_at:'updated_at'},every:'1d',note:'Status is the internal id of the ticket status (a number), as HubSpot keeps it: the account\'s pipeline settings say which is which. When a ticket was closed is not read.'},
   {id:'support-ticket-zendesk',source:'zendesk',operation:'tickets',params:{count:100000},key:'id',map:{kind:'type',since:'created_at',changed_at:'updated_at'},every:'1d'},
   {id:'support-ticket-zendesk-times',source:'zendesk',operation:'ticket_metrics',params:{count:100000},key:'ticket_id',create:false,map:{first_reply_minutes:'first_reply_minutes',resolution_minutes:'full_resolution_minutes',resolution_business_minutes:'full_resolution_business_minutes',solved_at:'solved_at',replies:'replies',reopens:'reopens'},every:'1d',note:'How long each ticket took: fills the tickets already there.'},
   {id:'support-ticket-salesforce',source:'salesforce',operation:'cases',params:{count:50000},key:'id',map:{kind:'type',channel:'origin',requester_id:'contact_id',assignee_id:'owner_id',organization_id:'account_id',since:'created_at',changed_at:'updated_at',solved_at:'closed_at'},every:'1d'}]},
 {id:'work_item',title:'Work items',also:'tasks issues bugs stories backlog project management 任务 缺陷 需求 项目管理',means:'The tasks, bugs and stories of a user\'s own team, from the trackers they connected.',needs:['jira','asana','trello','linear','clickup','github_account','monday'],
  definition:`class work_item {
  @layer data
  @means "One piece of work in a tracker its user connected: a task, a bug, a story, an epic. Named after the user, the platform and the item's key there."
  name: text, searchable "What it is, in a line"
  kind: text, indexed "Bug, task, story, epic …"
  status: text, indexed "Where it stands, by the team's own name"
  status_category: text, indexed "To Do, In Progress or Done"
  priority: text, indexed "How urgent it was marked"
  resolution: text "How it ended, once it did"
  project: text, indexed "The project it belongs to, by its key"
  assignee: text, indexed "Who has it"
  reporter: text "Who raised it"
  parent: text, indexed "The item above it: the epic of a story, the task of a sub-task"
  labels: text "Its labels, comma-separated"
  components: text "The parts of the product it touches, comma-separated"
  since: date, indexed "When it was raised"
  changed_at: date "When it last changed there"
  resolved_at: date "When it was resolved"
  due: date "The day it is due"
  estimate_hours: number "Hours it was estimated at"
  spent_hours: number "Hours logged on it"
  url: text "Its page on the platform"
}`,
  feeds:[{id:'work-item-asana',source:'asana',operation:'tasks',params:{count:50000},key:'id',map:{status:'section',status_category:'state',reporter:'created_by',labels:'tags',since:'created_at',changed_at:'updated_at',resolved_at:'completed_at',due:'due_on',spent_hours:'hours_spent'},every:'1d',note:'The tasks of every project in use; subtasks and tasks in no project are not read.'},
   {id:'work-item-linear',source:'linear',operation:'issues',params:{archived:true,count:50000},key:'id',map:{status:'state',status_category:'state_category',project:'team',components:'project',reporter:'creator',since:'created_at',changed_at:'updated_at',resolved_at:'ended_at'},every:'1d',note:'Every issue of the workspace, archived ones too. project is the team\'s key; Linear\'s own project is under components.'},
   {id:'work-item-clickup',source:'clickup',operation:'tasks',params:{count:50000},key:'id',map:{project:'list',components:'folder',reporter:'creator',labels:'tags',since:'created_at',changed_at:'updated_at',resolved_at:'ended_at'},every:'1d',note:'Every task of the Workspaces the token reaches, closed ones and subtasks too. project is the list a task is in; its folder is under components.'},
   {id:'work-item-github',source:'github_account',operation:'issues',params:{count:50000},key:'id',map:{status:'state',status_category:'state_category',project:'repository',reporter:'author',since:'created_at',changed_at:'updated_at',resolved_at:'closed_at'},every:'1d',note:'The issues and pull requests of the repository the connection names, else of the 30 repositories pushed to last. kind tells a pull request from an issue.'},
   {id:'work-item-monday',source:'monday',operation:'items',params:{count:50000},key:'id',map:{project:'board',components:'group',reporter:'creator',since:'created_at',changed_at:'updated_at'},every:'1d',note:'The items of the board the connection names, else of the 25 boards used last. monday.com keeps no day an item was done: resolved_at stays empty.'},
   {id:'work-item-trello',source:'trello',operation:'cards',params:{state:'all',count:50000},key:'id',map:{status:'list',status_category:'state',project:'board',assignee:'members',since:'created_at',changed_at:'updated_at',due:'due_at'},every:'1d',note:'The cards of every open board, archived ones too. A card\'s status is the list it is in.'},
   {id:'work-item-jira',source:'jira',operation:'issues',params:{jql:'created >= -730d ORDER BY updated DESC',count:100000},key:'id',map:{name:'summary',kind:'type',since:'created_at',changed_at:'updated_at'},every:'1d',note:'The issues raised in the last two years (Jira answers no search without a limit of some kind).'}]},
 {id:'form_response',title:'Form responses',also:'forms surveys questionnaire answers feedback nps leads sign-ups 表单 问卷 调查 反馈 报名',means:'What people answered to a user\'s own forms and surveys, from the form tools they connected.',needs:['typeform'],
  definition:`class form_response {
  @layer data
  @means "One filled-in form or survey from a form tool its user connected: who answered, what, and when. Named after the user, the platform and the answer's id there."
  name: text, searchable "The email given, or Response, and the form's title"
  form: text, indexed "The form it answers, by its title"
  email: text, indexed "The email the one who answered gave"
  answers: text, searchable "Every answer, a line each: the question, a colon, what was answered"
  answered: number "How many questions were answered"
  score: number "The score the form worked out, where it keeps one"
  hidden: text "What the form was told when it was opened (a campaign, a customer's id …)"
  platform: text, indexed "Filled on a mobile, a tablet or a desktop"
  referrer: text "The address the form was opened from"
  since: date, indexed "When it was submitted"
}`,
  feeds:[{id:'form-response-typeform',source:'typeform',operation:'responses',params:{count:50000},key:'id',map:{since:'submitted_at'},every:'1d',note:'The completed answers to every form of the account.'}]},
 {id:'booking',title:'Bookings',also:'appointments meetings scheduling calendar demos consultations calls reservations no-shows 预约 会议 约见 日程 演示 咨询',means:'The meetings people booked with a user, from the scheduling tools they connected: who, what kind, when, and whether it was held.',needs:['calendly'],
  definition:`class booking {
  @layer data
  @means "One person's booking of a meeting, from a scheduling tool its user connected: who booked, what kind of meeting, when, and how it ended. Named after the user, the platform and the booking's id there."
  name: text, searchable "Who booked"
  email: text, indexed "Their email"
  kind: text, indexed "The kind of meeting, by its name"
  status: text, indexed "booked (to come), held (its time has passed), canceled or no show"
  starts: date, indexed "When the meeting starts"
  ends: date "When the meeting ends"
  minutes: number "How long it is, in minutes"
  host: text, indexed "Who hosts it"
  place: text, indexed "How it is held: a video call, a phone call, in person"
  answers: text, searchable "What they answered when booking, a line each: the question, a colon, the answer"
  canceled_why: text "The reason given for canceling"
  source: text, indexed "Where they came from"
  campaign: text, indexed "The campaign that brought them"
  paid: number "What they paid to book"
  currency: text "In which currency"
  since: date, indexed "When they booked"
}`,
  feeds:[{id:'booking-calendly',source:'calendly',operation:'bookings',params:{count:2000},key:'id',map:{since:'booked_at'},every:'1d',note:'Who booked the 2,000 latest meetings of the account, canceled ones too. One request a meeting.'}]},
 {id:'employee',title:'Employees',also:'staff people HR human resources headcount directory team org hires leavers turnover 员工 人事 人力资源 花名册 编制 入职 离职',means:'The people who work at a user\'s own company, from the HR system they connected: who, what they do, where, under whom, since when.',needs:['bamboohr'],
  definition:`class employee {
  @layer data
  @means "One person who works, or worked, at the company whose HR system its user connected. Named after the user, the platform and the person's id there. Pay, birth dates and identity numbers are not kept."
  name: text, searchable "Their name"
  email: text, indexed "Work email"
  job_title: text, searchable "Their job"
  department: text, indexed "Department"
  division: text, indexed "Division"
  location: text, indexed "Where they work"
  manager: text, indexed "Who they report to"
  active: flag "With the company now"
  employment: text, indexed "Full-time, part-time, contractor …, in the company's own words"
  country: text, indexed "Country"
  since: date, indexed "The day they were hired"
  left: date, indexed "The day they left"
}`,
  feeds:[{id:'employee-bamboohr',source:'bamboohr',operation:'employees',params:{count:100000},key:'id',map:{since:'hired'},every:'1d',note:'Everyone the key\'s user may see, those who left too.'}]},
 {id:'time_off',title:'Time off',also:'leave vacation holidays sick days absence PTO away out of office 请假 休假 年假 病假 缺勤 考勤',means:'The time off the people of a user\'s own company asked for, from the HR system they connected: who, what kind, from when to when, and whether it was approved.',needs:['bamboohr'],
  definition:`class time_off {
  @layer data
  @means "One request for time off, from the HR system its user connected: who is away, what kind of leave, from when to when, how long, and where the request stands. Named after the user, the platform and the request's id there."
  name: text, searchable "Who is away"
  kind: text, indexed "Vacation, sick …, as the company names it"
  status: text, indexed "approved, denied, requested, canceled or superceded"
  starts: date, indexed "The first day away"
  ends: date "The last day away"
  duration: number "How much time, in unit"
  unit: text "days or hours"
  employee_id: text, indexed "The person's id on the platform"
  since: date, indexed "When it was asked for"
}`,
  feeds:[{id:'time-off-bamboohr',source:'bamboohr',operation:'time_off',params:{},key:'id',map:{since:'asked_on',duration:'amount'},every:'1d',note:'Requests from a year ago to half a year from now that the key\'s user may see. What the person wrote is not kept.'}]},
 {id:'time_entry',title:'Tracked time',also:'timesheets hours billable hours time tracking utilization worked hours 工时 工时表 计时 计费工时 人天 工时记录',means:'The time the people of a user\'s own company tracked, from the time tracker they connected: who, for which client and project, doing what, how long, billable or not.',needs:['harvest'],
  definition:`class time_entry {
  @layer data
  @means "One stretch of tracked time, from the time tracker its user connected: who worked, for which client and project, on what task, on which day, for how many hours, and whether it can be and has been invoiced. Named after the user, the platform and the entry's id there."
  person: text, indexed "Who tracked it"
  client: text, indexed "For which client"
  project: text, indexed "On which project"
  task: text, indexed "Doing what"
  hours: number "How long, in hours"
  billable: flag "Whether it can be invoiced"
  billed: flag "Whether it has been invoiced"
  rate: number "What an hour is invoiced at, in the client's currency"
  billable_amount: number "hours × rate where billable"
  cost: number "What the time cost the company"
  approval: text, indexed "unsubmitted, submitted or approved"
  notes: text, searchable "What was noted"
  since: date, indexed "The day the time was spent"
}`,
  feeds:[{id:'time-entry-harvest',source:'harvest',operation:'time_entries',params:{count:20000},key:'id',map:{since:'day'},every:'1d',note:'The 20,000 latest entries the token\'s user may see.'}]},
 {id:'email_campaign',title:'Email campaigns',also:'newsletter email marketing campaigns mailing 邮件营销 群发',means:'The mailings a user\'s own business sent, and how they did, from every mailing platform they connected.',needs:['mailchimp','klaviyo','brevo'],
  definition:`class email_campaign {
  @layer data
  @means "A mailing sent, or to be sent, to a list of people from a mailing account its user connected. Named after the user, the platform and the campaign's id there."
  name: text, searchable "What its makers call it"
  subject: text, searchable "The subject line, where the platform gives it"
  status: text, indexed "Where it stands, in the platform's own words (draft, scheduled, sent …)"
  audience: text "The list it went to, where the platform names it"
  sent_at: date, indexed "When it went out"
  recipients: number "How many were sent"
  opens: number "How many people opened it"
  clicks: number "How many people clicked a link in it"
  open_rate: number "People who opened it, as a share (0 to 1) of what was delivered"
  click_rate: number "People who clicked, as a share (0 to 1) of what was delivered"
}`,
  feeds:[{id:'email-campaign-brevo',source:'brevo',operation:'campaigns',params:{count:1000},key:'id',map:{opens:'unique_opens',clicks:'unique_clicks'},every:'1d',note:'The 1,000 latest sent campaigns; numbers for those of the last six months.'},
   {id:'email-campaign-mailchimp',source:'mailchimp',operation:'campaigns',params:{count:10000},key:'id',map:{opens:'unique_opens',clicks:'unique_clicks'},every:'1d'},
   {id:'email-campaign-klaviyo',source:'klaviyo',operation:'campaigns',params:{count:10000},key:'id',map:{opens:'unique_opens',clicks:'unique_clicks'},every:'1d',note:'Numbers for the campaigns of the last twelve months; Klaviyo gives no subject line.'}]},
 {id:'ad_result',title:'Advertising results',also:'advertising ads campaigns ppc spend roas 广告 投放 广告效果',means:'What a user\'s own advertising did each day, campaign by campaign, from every advertising platform they connected.',needs:['google_ads','meta_ads','linkedin_ads','tiktok_ads'],
  definition:`class ad_result {
  @layer data
  @means "What one advertising campaign did on one day, in an advertising account its user connected. Named after the user, the platform, the account, the campaign and the day."
  campaign: text, searchable "The campaign's name"
  channel: text, indexed "The advertising platform (Google Ads, Meta Ads)"
  account: text, indexed "The advertising account's name"
  account_id: text, indexed "The advertising account's number there"
  campaign_id: text, indexed "The campaign's number there"
  day: date, indexed "The day, by the account's clock"
  spend: number "What the advertising cost that day"
  impressions: number "How many times an ad was shown"
  clicks: number "How many times an ad was clicked"
  conversions: number "What the platform credits to the ads: conversions as the account counts them, or purchases"
  revenue: number "What those conversions were worth, as the account values them"
  currency: text "The account's currency, of spend and usually of revenue"
}`,
  feeds:[{id:'ad-result-google-ads',source:'google_ads',operation:'campaigns',params:{count:20000},key:'id',map:{day:'date',spend:'cost',revenue:'conversion_value'},every:'6h',note:'The last 30 days, a row a campaign and day; conversions are whatever the account counts as such.'},
   {id:'ad-result-meta-ads',source:'meta_ads',operation:'insights',params:{level:'campaign',count:20000},key:'id',map:{day:'date',conversions:'purchases',revenue:'purchase_value'},every:'6h',note:'The last 30 days, a row a campaign and day; conversions are purchases only.'},
   {id:'ad-result-linkedin-ads',source:'linkedin_ads',operation:'results',params:{},key:'id',map:{day:'date',revenue:'conversion_value'},every:'6h',note:'The last 30 days, a row a campaign and day, by UTC; conversions are those the advertiser tracks with LinkedIn.'},
   {id:'ad-result-tiktok-ads',source:'tiktok_ads',operation:'results',params:{},key:'id',map:{day:'date',revenue:'purchase_value'},every:'6h',note:'The last 30 days, a row a campaign and day; conversions are what each campaign is optimised for, revenue is website purchases.'}]},
 {id:'web_traffic',title:'Website traffic',also:'web analytics visitors sessions pageviews 网站流量 访问量',means:'Visits to a user\'s own websites and apps each day, by the channel they came through, from the analytics they connected.',needs:['google_analytics'],
  definition:`class web_traffic {
  @layer data
  @means "The visits to one website or app on one day that came through one channel, from an analytics account its user connected. Named after the user, the platform, the property, the day and the channel."
  channel: text, indexed "How the visitors came (Organic Search, Paid Search, Direct, Email …)"
  property: text, indexed "The website or app, by its number in the analytics"
  day: date, indexed "The day, by the property's clock"
  sessions: number "Visits that began"
  users: number "People who visited; not to be added up across days or channels"
  new_users: number "People seen for the first time"
  conversions: number "Key events: what the site's owner marked as mattering (a purchase, a sign-up)"
  revenue: number "What the visits brought in, where the site reports it"
  currency: text "The currency of revenue"
}`,
  feeds:[{id:'web-traffic-google-analytics',source:'google_analytics',operation:'report',params:{by:'channel',count:20000},key:'id',map:{day:'date',conversions:'key_events'},every:'6h',note:'The last 28 days of the connection\'s property, a row a day and channel.'}]},
 {id:'search_query',title:'Search queries',also:'seo search keywords rankings impressions 搜索词 关键词 排名',means:'What people searched for when a user\'s own website was shown in Google Search, day by day, from the search consoles they connected.',needs:['search_console'],
  definition:`class search_query {
  @layer data
  @means "One query for which one page of a website was shown in Google Search on one day, from a search console its user connected. Named after the user, the platform, the site, the day, the query and the page."
  query: text, searchable "What was searched for"
  site: text, indexed "The website, as the search console writes it"
  day: date, indexed "The day, Pacific Time"
  page: text, searchable "The address of the page that was shown"
  clicks: number "How many times the result was clicked"
  impressions: number "How many times the result was shown"
  ctr: number "Clicks as a share (0 to 1) of impressions"
  position: number "Average position of the result, 1 being the top"
}`,
  feeds:[{id:'search-query-search-console',source:'search_console',operation:'performance',params:{by:['date','query','page'],count:50000},key:'id',map:{day:'date'},every:'1d',note:'The last 28 settled days of the connection\'s site: the most clicked queries and pages of each day, not the rare ones Google withholds.'}]},
 {id:'invoice',title:'Invoices',also:'invoices bills billing receivables accounts receivable 发票 账单 应收',means:'Invoices a user\'s own business sent to its customers, from every accounting and billing platform they connected.',needs:['quickbooks','xero','stripe','chargebee'],
  definition:`class invoice {
  @layer data
  @means "An invoice sent to a customer, from an accounting or billing account its user connected. Named after the user, the platform and the invoice's id there."
  number: text, indexed "The invoice's number as the customer sees it"
  customer: text, searchable "Who it was sent to"
  customer_id: text, indexed "Who it was sent to, by their id on the platform"
  customer_email: text, indexed "Their e-mail address, where the platform gives it"
  issued_at: date, indexed "The invoice's date"
  due_at: date, indexed "When it is due"
  total: number "What it comes to, tax included"
  tax: number "Tax in the total"
  balance: number "What is still owed on it"
  status: text, indexed "Where it stands, in the platform's own words (paid, open, overdue, AUTHORISED, draft, void …)"
  currency: text "The currency of the amounts"
}`,
  feeds:[{id:'invoice-chargebee',source:'chargebee',operation:'invoices',params:{count:20000},key:'id',map:{issued_at:'date',due_at:'due_date',balance:'amount_due'},every:'6h',note:'Chargebee names the customer of an invoice by id only.'},
   {id:'invoice-quickbooks',source:'quickbooks',operation:'invoices',params:{count:20000},key:'id',map:{issued_at:'date',due_at:'due_date',customer_email:'email'},every:'6h',note:'QuickBooks keeps no status: paid, open or overdue is worked out from what is owed and the due day.'},
   {id:'invoice-xero',source:'xero',operation:'invoices',params:{kind:'sales',count:20000},key:'id',map:{issued_at:'date',due_at:'due_date',customer:'contact',customer_id:'contact_id',balance:'amount_due'},every:'6h',note:'Sales invoices only; bills from suppliers are left out.'},
   {id:'invoice-stripe',source:'stripe',operation:'invoices',params:{count:10000},key:'id',map:{issued_at:'created',due_at:'due_date',customer:'customer_name',balance:'amount_remaining'},every:'6h'}]},
 // ── what people keep themselves: each takes entries from the people who use the platform (@entries members), and what
 //    one adds is theirs to read and change. Brought in with pages ({pages: "members"}) they come with the page to add
 //    to them and work with what was added. ──
 {id:'note',title:'Notes',also:'notes notebook memo jot write down knowledge wiki 笔记 记事 备忘 随手记 知识库',means:'Notes people write for themselves: a title, the note, tags, and whether it is pinned.',pages:[{id:'capture',params:{fields:['title','body','tags','pinned']}},{id:'write'},{id:'desk',params:{fields:['title','body','tags','pinned']}}],
  definition:`class note {
  @layer data
  @entries members
  @means "A note someone wrote for themselves."
  title: text, required, searchable "What it is about, in a line"
  body: text, searchable "The note itself"
  tags: list "Words to find it by"
  pinned: flag, indexed "Kept at hand"
  noted_on: date "The day it is about"
}`},
 {id:'reading',title:'Reading record',also:'read later reading list articles bookmarks clippings web clipper saved links papers 阅读记录 稍后读 收藏 剪藏 文章 书签 读过',means:'Pages of the web someone read or means to read: the address they kept, and what the platform read there — its title, where it is from, what it says in short, its main points, pages to read on and its words, so it is found again by searching.',
  pages:[{id:'clip'}],jobs:[{id:'data.read_links',params:{url:'url'}}],
  definition:`class reading {
  @layer data
  @entries members
  @means "A page of the web someone kept: its address, and what was read there."
  url: text, required, indexed "The address of the page, as it was kept"
  title: text, searchable "Its title"
  site: text, indexed "The site it is on"
  author: text "Who wrote it, where the page says"
  published: date "The day it was published, where the page says"
  summary: text, searchable "What it says, in short"
  points: list "Its main points"
  further: json "Pages it points to, to read on: [{title, url}]"
  text: text, searchable "The words of the page"
  image: text "The address of its picture"
  language: text "The language it is written in"
  words: number "How many words it has"
  my_note: text, searchable "What the reader thought of it"
  tags: list "Words to find it by"
  state: text, indexed "read, or not read (the page could not be read)"
  problem: text "Why it could not be read"
  read_at: date "The day the platform read it"
}`},
 {id:'todo',title:'Things to do',also:'todo to-do tasks checklist reminders 待办 任务 清单 提醒',means:'Things people mean to do: what, by when, how pressing, and whether it is done.',pages:[{id:'checklist'}],
  definition:`class todo {
  @layer data
  @entries members
  @means "A thing someone means to do."
  title: text, required, searchable "What is to be done"
  done: flag, indexed "Whether it is done"
  due: date "The day it is due"
  priority: text, indexed "high, normal or low"
  note: text "Anything more about it"
}`},
 {id:'feedback',title:'Feedback',also:'feedback rating review satisfaction survey comments stars 反馈 评价 评分 满意度 意见',means:'What people thought of something: a mark out of five, what it was about, and a word of why.',pages:[{id:'rate',params:{score:'rating'}}],
  definition:`class feedback {
  @layer data
  @entries members
  @means "One person's mark for one thing, and why."
  rating: number, required "The mark, 1 (poor) to 5 (very good)"
  about: text, indexed "What it is about: a visit, an order, a lesson"
  comment: text, searchable "Why, in their words"
  given_on: date "The day it was given"
}`},
 {id:'journal_entry',title:'Journal',also:'journal diary log daily reflections 日记 日志 记录 复盘',means:'A journal: a day, what happened, and how it felt.',pages:[{id:'capture',params:{fields:['title','body','day','mood']}}],
  definition:`class journal_entry {
  @layer data
  @entries members
  @means "One entry of someone's journal."
  title: text, required, searchable "The day in a line"
  body: text, searchable "What happened"
  day: date "The day it is about"
  mood: number "How it felt, 1 (bad) to 5 (very good)"
}`},
 {id:'expense_claim',title:'Expense claims',also:'expenses claims reimbursement receipts travel costs 报销 费用 发票 差旅',means:'Money people spent for work and ask back: the day, what on, how much, and where it stands.',pages:[{id:'entry',params:{fields:['merchant','spent_on','amount','currency','category','note']}},{id:'attach',params:{fields:['receipt','merchant','spent_on','amount','category']}}],
  definition:`class expense_claim {
  @layer data
  @entries members
  @means "One expense someone asks to be paid back."
  merchant: text, required, searchable "Who was paid"
  spent_on: date, required "The day it was spent"
  amount: number, required "How much"
  currency: text "The currency, as a three-letter code"
  category: text, indexed "travel, meals, lodging, supplies, software or other"
  note: text "What it was for"
  receipt: text "The receipt: a file kept here"
  status: text, indexed "submitted, approved, paid or refused"
}`},
 {id:'service_request',title:'Requests',also:'requests tickets help desk it support facilities ask 申请 请求 工单 报修 求助',means:'What people ask a team for: what they need, how pressing it is, and where it stands.',pages:[{id:'entry',params:{fields:['subject','details','kind','urgency']}}],
  definition:`class service_request {
  @layer data
  @entries members
  @means "Something one person asked a team to do."
  subject: text, required, searchable "What is asked, in a line"
  details: text, searchable "What is needed, in full"
  kind: text, indexed "What kind: access, equipment, repair, question or other"
  urgency: text, indexed "low, normal or high"
  status: text, indexed "open, under way, done or declined"
  answer: text "What the team said"
}`},
 {id:'idea',title:'Ideas',also:'ideas suggestions proposals brainstorm backlog 想法 点子 建议 提案',means:'Ideas people put forward for everyone to read: what, and why it matters.',pages:[{id:'wall',params:{fields:['title','why','area']}}],
  definition:`class idea {
  @layer data
  @entries members
  @means "An idea someone put forward."
  title: text, required, searchable "The idea, in a line"
  why: text, searchable "Why it matters"
  area: text, indexed "What it is about"
  raised_on: date "The day it was raised"
}`},
 {id:'question',title:'Questions',also:'questions q&a ask faq town hall meeting 提问 问答 问题 答疑',means:'Questions people ask in the open, and the answers they got.',pages:[{id:'wall',params:{fields:['asks','topic']}}],
  definition:`class question {
  @layer data
  @entries members
  @means "A question someone asked."
  asks: text, required, searchable "The question"
  topic: text, indexed "What it is about"
  answer: text, searchable "The answer it got"
  answered: flag, indexed "Whether it was answered"
}`},
 {id:'meeting_note',title:'Meeting notes',also:'meeting minutes notes decisions action items 会议纪要 会议记录 决议 行动项',means:'What was said and decided at a meeting: who was there, the decisions, and what is to be done next.',pages:[{id:'entry',params:{fields:['title','held_on','attendees','notes','decisions','next_steps']}},{id:'write',params:{body:'notes'}}],
  definition:`class meeting_note {
  @layer data
  @entries members
  @means "The notes of one meeting."
  title: text, required, searchable "What the meeting was"
  held_on: date "The day it was held"
  attendees: list "Who was there"
  notes: text, searchable "What was said"
  decisions: text, searchable "What was decided"
  next_steps: text, searchable "What is to be done, and by whom"
}`},
 {id:'enquiry',title:'Enquiries',also:'enquiry inquiry contact form lead sign up interest callback 咨询 询盘 联系表单 留资 线索',means:'People who got in touch: who they are, how to reach them, and what they want.',pages:[{id:'entry',params:{fields:['name','email','phone','company','message']}}],
  definition:`class enquiry {
  @layer data
  @entries members
  @means "One person getting in touch."
  name: text, required, searchable "Their name"
  email: text "Their email address"
  phone: text "Their phone number"
  company: text, indexed "Where they work"
  message: text, searchable "What they want"
  status: text, indexed "new, answered or closed"
}`},
 {id:'handed_file',title:'Files handed in',also:'files uploads documents attachments submissions paperwork scans 文件 上传 附件 材料 提交 资料 扫描件',means:'Files people hand in — a contract, a form, a scan, a photo: what it is, what it is for, and the file itself.',pages:[{id:'attach',params:{fields:['file','title','kind','note']}}],
  definition:`class handed_file {
  @layer data
  @entries members
  @means "A file someone handed in, and what it is."
  title: text, searchable "What it is, in a line"
  file: text, required "The file: one kept here"
  kind: text, indexed "contract, form, report, photo, receipt or other"
  note: text, searchable "What it is for"
  handed_on: date "The day it was handed in"
}`},
 {id:'drive_item',title:'Folders and files',also:'folders files drive directory file system documents library shared drive explorer root folder 文件夹 文件 网盘 目录 文件系统 资料库 文档库 共享盘',means:'Files kept in folders, as on a disk: a folder holds folders and files; each one names the folder it is in.',pages:[{id:'folders'}],
  definition:`class drive_item {
  @layer data
  @entries members
  @means "A folder, or a file in one: with no file it is a folder."
  name: text, required, searchable "What it is called"
  parent: ref drive_item "The folder it is in (empty at the top)"
  file: text "The file: one kept here (empty for a folder)"
  note: text, searchable "What it is, or what it is for"
}`},
 {id:'decision',title:'Decisions',also:'decision log record adr rationale 决策 决定 决议 记录',means:'Decisions a team took: what was decided, why, who decided, and when.',pages:[{id:'entry',params:{fields:['title','decided_on','decided_by','why','instead_of']}}],
  definition:`class decision {
  @layer data
  @entries members
  @means "One decision, kept so it is not argued again."
  title: text, required, searchable "What was decided"
  decided_on: date "The day"
  decided_by: text, indexed "Who decided"
  why: text, searchable "The reasons"
  instead_of: text "What was considered and not chosen"
}`},
];
// Beside those above: the classes people keep by hand — at work, for themselves, in the field (entries-*.ts).
PACKS.push(...WORK_ENTRIES,...LIFE_ENTRIES,...OPS_ENTRIES,...TRADE_ENTRIES,...CARE_ENTRIES,...FIELD_ENTRIES,...MORE_ENTRIES,...DOCS_ENTRIES);
export function classLibrary():Record<string,ClassPack>{return Object.fromEntries(PACKS.map(p=>[p.id,p]));}
