// Presentation only. Keep the filing's member keys for history, colors, links
// and joins. The same member (e.g. "services") can mean different things at
// different issuers. Never derive a reporting category by replacing substrings.
function revenueLabel(name, nameZh = name) {
  return Object.freeze({ name, nameZh });
}

const REVENUE_LABELS_BY_COMPANY = {
  amazon: {
    thirdpartysellerservices: revenueLabel("Third-Party Seller Services", "第三方卖家服务"),
    advertisingservices: revenueLabel("Advertising Services", "广告服务"),
    subscriptionservices: revenueLabel("Subscription Services", "订阅服务"),
    physicalstores: revenueLabel("Physical Stores", "实体门店"),
    otherservices: revenueLabel("Other", "其他"),
  },
  alphabet: {
    // The parser's legacy Play and AdMob keys cover broader categories.
    adrevenue: revenueLabel("Google Advertising", "谷歌广告"),
    searchadvertising: revenueLabel("Google Search & Other", "谷歌搜索及其他"),
    youtube: revenueLabel("YouTube Ads", "YouTube 广告"),
    admob: revenueLabel("Google Network", "谷歌广告网络"),
    googlecloud: revenueLabel("Google Cloud", "谷歌云"),
    googleplay: revenueLabel("Subscriptions, Platforms & Devices", "订阅、平台及设备"),
    googleproperties: revenueLabel("Google Properties", "谷歌自有平台"),
    googleotherinclcloud: revenueLabel("Google Other (incl. Cloud)", "谷歌其他业务（含云）"),
    otherrevenue: revenueLabel("Other Bets & Hedging", "其他创新业务及套期保值"),
  },
  apple: {
    wearables: revenueLabel("Wearables, Home & Accessories", "可穿戴设备、家居及配件"),
  },
  microsoft: {
    microsoft365cloud: revenueLabel("Microsoft 365 Cloud", "Microsoft 365 云"),
    productivityandserverlicensing: revenueLabel("Productivity & Server Licensing", "生产力与服务器许可"),
    industrysolutions: revenueLabel("Industry Solutions", "行业解决方案"),
    frontierandsupportservices: revenueLabel("Frontier & Support Services", "前沿与支持服务"),
    searchandadvertising: revenueLabel("Search & Advertising", "搜索与广告"),
    xbox: revenueLabel("Xbox"),
    windowsoemanddevices: revenueLabel("Windows OEM & Devices", "Windows OEM 与设备"),
  },
  meta: {
    familyofapps: revenueLabel("Family of Apps", "应用家族"),
    realitylabs: revenueLabel("Reality Labs"),
  },
  tesla: {
    services: revenueLabel("Services & Other", "服务及其他"),
    energygenerationstorage: revenueLabel("Energy Generation & Storage", "发电与储能"),
    autosales: revenueLabel("Automotive Sales", "汽车销售"),
    leasing: revenueLabel("Automotive Leasing", "汽车租赁"),
    regulatorycredits: revenueLabel("Regulatory Credits", "汽车监管积分"),
  },
  nvidia: {
    oemip: revenueLabel("OEM & IP", "OEM 与 IP"),
  },
  tsmc: {
    hpc: revenueLabel("HPC", "高性能计算"),
    iot: revenueLabel("IoT", "物联网"),
  },
  spacex: {
    intelligence: revenueLabel("SI", "智能业务（SI）"),
    sisolutionsandinfrastructure: revenueLabel("SI Solutions & Infrastructure", "SI 解决方案与基础设施"),
    connectivity: revenueLabel("Connectivity", "星链通信"),
    consumer: revenueLabel("Consumer", "星链个人用户"),
    enterpriseandgovernment: revenueLabel("Enterprise & Government", "企业与政府"),
    launchservices: revenueLabel("Launch Services", "发射服务"),
    launchanddevelopment: revenueLabel("Launch & Development", "发射与开发"),
  },
  samsung: {
    ds: revenueLabel("Device Solutions (DS)", "半导体（DS）"),
    dx: revenueLabel("Device eXperience (DX)", "设备体验（DX）"),
    sdc: revenueLabel("Samsung Display (SDC)", "三星显示（SDC）"),
    ce: revenueLabel("Consumer Electronics (CE)", "消费电子（CE）"),
    im: revenueLabel("IT & Mobile (IM)", "IT 与移动通信（IM）"),
    dp: revenueLabel("Display Panel (DP)", "显示面板（DP）"),
  },
  "sk-hynix": {
    dram: revenueLabel("DRAM (incl. HBM)", "DRAM（含 HBM）"),
    nand: revenueLabel("NAND Flash & Storage", "NAND 闪存与存储"),
  },
  oracle: {
    cloudinfrastructure: revenueLabel("Cloud Infrastructure (IaaS)", "云基础设施（IaaS）"),
    cloudapplications: revenueLabel("Cloud Applications (SaaS)", "云应用（SaaS）"),
    softwarelicense: revenueLabel("Software Licenses", "软件许可"),
    softwaresupport: revenueLabel("Software Support", "软件支持"),
    cloudlicensebusiness: revenueLabel("Cloud & License", "云与软件许可"),
  },
  asml: {
    netsystemsales: revenueLabel("Net System Sales", "系统销售净额"),
    installedbasemanagement: revenueLabel("Installed Base Management", "装机服务与升级"),
    metrologyinspection: revenueLabel("Metrology & Inspection", "计量与检测"),
    arfi: revenueLabel("ArF Immersion", "ArF 浸润式光刻"),
  },
  berkshire: {
    serviceretailbusinesses: revenueLabel("Service & Retailing", "服务与零售"),
    pilottravelcentersllc: revenueLabel("Pilot Travel Centers", "Pilot 旅行中心"),
    mclanecompany: revenueLabel("McLane"),
    manufacturingbusinesses: revenueLabel("Manufacturing", "制造业"),
    burlingtonnorthernsantafecorporation: revenueLabel("BNSF Railway", "BNSF 铁路"),
    berkshirehathawayenergycompany: revenueLabel("Berkshire Hathaway Energy", "伯克希尔能源"),
  },
  walmart: {
    walmartus: revenueLabel("Walmart U.S.", "沃尔玛美国"),
    samsclub: revenueLabel("Sam's Club U.S.", "山姆会员店（美国）"),
    corporate: revenueLabel("Corporate & Support", "总部与支持部门"),
  },
  jpmorgan: {
    consumercommunitybanking: revenueLabel("Consumer & Community Banking", "个人与社区银行"),
    corporateinvestmentbank: revenueLabel("Corporate & Investment Bank", "企业与投资银行"),
    corporatenon: revenueLabel("Corporate", "公司总部"),
  },
  "bank-of-america": {
    consumerbanking: revenueLabel("Consumer Banking", "个人银行"),
  },
  mastercard: {
    paymentnetwork: revenueLabel("Payment Network", "支付网络"),
    valueaddedservicesandsolutions: revenueLabel("Value-Added Services & Solutions", "增值服务与解决方案"),
  },
  "eli-lilly": {
    cardiometabolichealth: revenueLabel("Cardiometabolic Health", "心血管与代谢健康"),
    diabetesobesity: revenueLabel("Diabetes & Obesity", "糖尿病与肥胖"),
    productserviceother: revenueLabel("Other Products & Services", "其他产品与服务"),
  },
  jnj: {
    medtech: revenueLabel("MedTech", "医疗科技"),
    consumer: revenueLabel("Consumer Health", "消费者健康"),
  },
  abbvie: {
    botoxtherapeutic: revenueLabel("Botox Therapeutic", "保妥适（治疗）"),
    botoxcosmetic: revenueLabel("Botox Cosmetic", "保妥适（医美）"),
    otheraesthetics: revenueLabel("Other Aesthetics", "其他医美产品"),
    linzessconstella: revenueLabel("Linzess / Constella"),
    juvedermcollection: revenueLabel("Juvéderm Collection", "乔雅登系列"),
    androgel: revenueLabel("AndroGel"),
    vyalev: revenueLabel("Vyalev"),
    mavyret: revenueLabel("Mavyret"),
    skyrizi: revenueLabel("Skyrizi", "利生奇珠单抗"),
    rinvoq: revenueLabel("Rinvoq", "乌帕替尼"),
    humira: revenueLabel("Humira", "修美乐"),
    venclexta: revenueLabel("Venclexta", "维奈克拉"),
  },
  exxon: {
    chemicalproducts: revenueLabel("Chemical Products", "化工产品"),
    specialtyproducts: revenueLabel("Specialty Products", "特种产品"),
  },
  caterpillar: {
    machinerypowerenergy: revenueLabel("Machinery, Power & Energy", "机械、动力与能源"),
    machineryenergytransportation: revenueLabel("Machinery, Energy & Transportation", "机械、能源与运输"),
  },
  costco: {
    membership: revenueLabel("Membership Fees", "会员费"),
    membershipfee: revenueLabel("Membership Fees", "会员费"),
    netsales: revenueLabel("Net Sales", "净销售额"),
    nonfoods: revenueLabel("Non-Foods", "非食品"),
  },
  "coca-cola": {
    pacific: revenueLabel("Asia Pacific", "亚太"),
  },
  "procter-gamble": {
    fabriccarehomecare: revenueLabel("Fabric & Home Care", "织物与家居护理"),
    babyfemininefamilycare: revenueLabel("Baby, Feminine & Family Care", "婴儿、女性及家庭护理"),
    grooming: revenueLabel("Grooming", "剃须与理容"),
    corporate: revenueLabel("Corporate", "公司总部"),
  },
  palantir: {
    commercial: revenueLabel("Commercial", "商业客户"),
    governmentoperating: revenueLabel("Government", "政府客户"),
  },
  netflix: {
    dvd: revenueLabel("DVD Rentals", "DVD 租赁"),
    emea: revenueLabel("EMEA", "欧洲、中东和非洲"),
    apac: revenueLabel("APAC", "亚太"),
  },
  tencent: {
    fintechandbusinessservices: revenueLabel("FinTech & Business Services", "金融科技与企业服务"),
    ecommercetransactions: revenueLabel("E-Commerce Transactions", "电子商务交易"),
  },
  alibaba: {
    alibabaecommercegroup: revenueLabel("Alibaba E-Commerce Group", "阿里巴巴电商集团"),
    alibabachinaecommercegroup: revenueLabel("Alibaba China E-Commerce Group", "阿里巴巴中国电商集团"),
    alidcg: revenueLabel("International Digital Commerce Group", "国际数字商业集团"),
    allothers: revenueLabel("All Others", "其他业务"),
    quickcommerce: revenueLabel("Quick Commerce", "即时零售"),
    chinacommerce: revenueLabel("China Commerce", "中国商业"),
    internationalcommerce: revenueLabel("International Commerce", "国际商业"),
    localconsumerservices: revenueLabel("Local Consumer Services", "本地消费者服务"),
    digitalmediaandentertainment: revenueLabel("Digital Media & Entertainment", "数字媒体与娱乐"),
    innovationinitiativesandothers: revenueLabel("Innovation Initiatives & Others", "创新业务及其他"),
    corecommerce: revenueLabel("Core Commerce", "核心商业"),
    cloud: revenueLabel("Alibaba Cloud", "阿里云"),
    cloudcomputing: revenueLabel("Cloud Computing", "云计算"),
    cainiao: revenueLabel("Cainiao", "菜鸟"),
    dmeg: revenueLabel("Digital Media & Entertainment Group", "大文娱集团"),
    customermanagement: revenueLabel("Customer Management", "客户管理"),
    directsaleslogisticsothers: revenueLabel("Direct Sales, Logistics & Others", "直营、物流及其他"),
    directsaleslogisticsandothers: revenueLabel("Direct Sales, Logistics & Others", "直营、物流及其他"),
    directsalesandothers: revenueLabel("Direct Sales & Others", "直营及其他"),
    chinacommercewholesale: revenueLabel("China Wholesale", "中国批发商业"),
    internationalcommerceretail: revenueLabel("International Retail", "国际零售商业"),
    internationalcommercewholesale: revenueLabel("International Wholesale", "国际批发商业"),
  },
  byd: {
    transportationelectricalmanufacturing: revenueLabel("Transport Equipment & Electrical Manufacturing", "交通运输设备及电气制造业"),
    dailyelectronicdevicesmanufacturing: revenueLabel("Consumer Electronics Manufacturing", "日用电子器件制造业"),
  },
  xiaomi: {
    smartphonexaiot: revenueLabel("Smartphone × AIoT", "手机 × AIoT"),
    smartevaiandothernewinitiatives: revenueLabel("Smart EVs, AI & New Initiatives", "智能电动汽车、AI 及其他新业务"),
    iotandlifestyleproducts: revenueLabel("IoT & Lifestyle Products", "IoT 与生活消费产品"),
    internetservices: revenueLabel("Internet Services", "互联网服务"),
    otherrelatedbusinesses: revenueLabel("Other Related Businesses", "其他相关业务"),
  },
  netease: {
    ecommerce: revenueLabel("E-Commerce", "电商业务"),
    cloudmusic: revenueLabel("NetEase Cloud Music", "网易云音乐"),
    gamesandrelatedvalueaddedservices: revenueLabel("Games & Related VAS", "游戏及相关增值服务"),
    innovativebusinessesandothers: revenueLabel("Innovative Businesses & Others", "创新业务及其他"),
    emailandothers: revenueLabel("Email & Others", "邮箱及其他"),
    advertisingservices: revenueLabel("Advertising Services", "广告服务"),
  },
  meituan: {
    corelocalcommerce: revenueLabel("Core Local Commerce", "核心本地商业"),
    newinitiatives: revenueLabel("New Initiatives", "新业务"),
    fooddelivery: revenueLabel("Food Delivery", "餐饮外卖"),
    instorehoteltravel: revenueLabel("In-Store, Hotel & Travel", "到店、酒店及旅游"),
    newinitiativesandothers: revenueLabel("New Initiatives & Others", "新业务及其他"),
  },
  jd: {
    netproductrevenues: revenueLabel("Net Product Revenue", "商品净收入"),
    netservicerevenues: revenueLabel("Net Service Revenue", "服务净收入"),
    electronicsandhomeappliancesrevenues: revenueLabel("Electronics & Home Appliances", "电子产品及家电收入"),
    generalmerchandiserevenues: revenueLabel("General Merchandise", "日用百货收入"),
    marketplaceandmarketingrevenues: revenueLabel("Marketplace & Marketing", "平台与营销收入"),
    logisticsandotherservicerevenues: revenueLabel("Logistics & Other Services", "物流及其他服务收入"),
  },
};

function revenueLabelOverride(companyId, key, name) {
  // Before FY23 Q4 this line was still reported as Google other. It is
  // distinct from the older "Google other incl. Cloud" series.
  if (companyId === "alphabet" && key === "googleplay" && normalizeLabelKey(name) === "googleother") {
    return revenueLabel("Google Other", "谷歌其他业务");
  }
  const label = REVENUE_LABELS_BY_COMPANY[companyId]?.[key] || BAR_SEGMENT_LABEL_OVERRIDES[key];
  return label?.nameZh ? label : null;
}

// Apply after template selection so legacy presets and detail rows get the
// same names as the legend without changing the keys used to connect flows.
function withRevenueDisplayLabel(companyId, item) {
  const key = canonicalBarSegmentKey(companyId, item.memberKey || item.key || item.id, item.name);
  if (!key || key === "reportedrevenue") return item;
  const label = revenueLabelOverride(companyId, key, item.name);
  if (!label) return item;
  return {
    ...item, ...label, preserveOfficialLabel: true,
    displayLines: wrapLines(label.name, item.compactLabel ? 14 : 16),
  };
}

// Prefer a phrase boundary to cutting a product name in half. This only
// affects the source columns, not expense labels or the text exported to CSV.
function wrapRevenueLabel(text, fontSize, maxWidth, maxLines) {
  const lines = wrapLabelWithMaxWidth(text, fontSize, maxWidth, { maxLines });
  if (lines.length < 2) return lines;
  if (!isCjkLabelText(text)) {
    // Avoid a single ampersand on a line of its own.
    const orphan = lines.findIndex(line => line === "&");
    if (orphan > 0) lines.splice(orphan - 1, 2, lines[orphan - 1] + " &");
    return lines;
  }
  if (maxLines !== 2) return lines;
  // Six full-width glyphs at 28 px miss the 166 px column by just 2 px.
  if (approximateTextWidth(text, fontSize) <= maxWidth + 2) return [text];
  const qualifier = text.match(/^(.+?)(（[^（）]+）)$/u);
  if (qualifier) return [qualifier[1], qualifier[2]];
  const splits = [];
  for (const match of text.matchAll(/、|[与及和]|收入$|服务$|解决方案$|基础设施$/gu)) {
    const at = match.index + (match[0] === "、" ? 1 : 0);
    const pair = [text.slice(0, at).trim(), text.slice(at).trim()];
    if (!pair.every(line => line.length >= 2)) continue;
    const width = approximateTextBlockWidth(pair, fontSize);
    if (width <= Math.max(maxWidth, approximateTextBlockWidth(lines, fontSize)) + 2) {
      splits.push({ pair, width });
    }
  }
  return splits.sort((a, b) => a.width - b.width)[0]?.pair || lines;
}
