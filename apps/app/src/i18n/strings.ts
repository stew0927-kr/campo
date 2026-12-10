// 화면 문구 번역표(영어·중국어 간체·일본어). 키는 한국어 원문 그대로다 — 화면 코드는 한국어를 그대로 쓰고, kit 컴포넌트와
// 일부 화면이 그리기 직전에 tr()로 바꾼다. 표에 없는 문구(축제 이름·부스 이름·서버 공지 같은 콘텐츠, 계약이 주는 길안내 문장)는
// 한국어 그대로 보인다. React를 import하지 않는다(Node 테스트용).
export type Lang = 'ko' | 'en' | 'zh' | 'ja';
type Row = readonly [en: string, zh: string, ja: string];

export const STRINGS: Record<string, Row> = {
  // 하단 탭·페이지 제목
  '지도': ['Map', '地图', '地図'],
  '논술': ['Essay', '论述', '論述'],
  '축제': ['Festival', '庆典', '学園祭'],
  '행사': ['Events', '活动', 'イベント'],
  '내정보': ['My', '我的', 'マイ'],
  '논술 안내': ['Essay Exam Guide', '论述考试指南', '論述試験案内'],
  '학교행사': ['Campus Events', '校园活动', '学内イベント'],
  '시험 시간·입실 마감·고사장 길찾기': ['Exam times, check-in deadlines and room directions', '考试时间·入场截止·考场导航', '試験時間・入室締切・試験室への道案内'],
  '설명회·특강·행사 안내': ['Info sessions, lectures and events', '说明会·讲座·活动指南', '説明会・特別講義・イベント案内'],

  // 공통 버튼·상태
  '길찾기': ['Directions', '导航', '道案内'],
  '여기까지 길찾기': ['Directions here', '导航到这里', 'ここまで道案内'],
  '고사장 길찾기': ['Directions to exam room', '导航到考场', '試験室へ道案内'],
  '상세 보기 ›': ['Details ›', '详情 ›', '詳細 ›'],
  '상세 안내': ['Details', '详细信息', '詳細案内'],
  '다시 불러오기': ['Reload', '重新加载', '再読み込み'],
  '검색어 지우기': ['Clear search', '清除搜索', '検索語を消去'],
  '검색어 초기화': ['Clear search', '清除搜索', '検索語をリセット'],
  '검색 및 필터 초기화': ['Reset search and filters', '重置搜索和筛选', '検索とフィルターをリセット'],
  '전체': ['All', '全部', 'すべて'],
  '전체 보기': ['See all', '查看全部', 'すべて見る'],
  '전체 일정 보기': ['See full schedule', '查看全部日程', '全日程を見る'],
  '닫기': ['Close', '关闭', '閉じる'],
  '뒤로': ['Back', '返回', '戻る'],
  '확인': ['OK', '确定', 'OK'],
  '이전': ['Previous', '上一个', '前へ'],
  '다음': ['Next', '下一个', '次へ'],
  '이전 단계': ['Previous step', '上一步', '前のステップ'],
  '다음 단계': ['Next step', '下一步', '次のステップ'],
  '해제': ['Remove', '取消', '解除'],
  '예시': ['Sample', '示例', 'サンプル'],
  '예시 일정': ['Sample schedule', '示例日程', 'サンプル日程'],
  '종료된 일정': ['Ended', '已结束', '終了'],
  '고정': ['Pinned', '置顶', '固定'],
  '고정 공지': ['Pinned notices', '置顶公告', '固定のお知らせ'],
  '장소': ['Place', '地点', '場所'],
  '부스': ['Booth', '摊位', 'ブース'],
  '기타': ['Other', '其他', 'その他'],
  '위치': ['Location', '位置', '場所'],
  '주최': ['Host', '主办', '主催'],
  '기간': ['Period', '期间', '期間'],
  '소개': ['About', '介绍', '紹介'],
  '공지 전': ['TBA', '待公布', '未発表'],
  '예시 정보 안내': ['Showing sample information', '正在显示示例信息', 'サンプル情報を表示中'],
  '데이터 출처 안내': ['About this data', '数据来源说明', 'データの出典'],
  '불러오는 중…': ['Loading…', '加载中…', '読み込み中…'],
  '서버에 연결하지 못해 예시 정보를 표시하고 있습니다. 실제 일정은 학교 공식 공지를 확인해 주세요.': ['Could not reach the server, so sample information is shown. Check the official school notices for the real schedule.', '无法连接服务器，正在显示示例信息。实际日程请以学校官方公告为准。', 'サーバーに接続できないため、サンプル情報を表示しています。実際の日程は学校の公式のお知らせをご確認ください。'],
  '서버에 연결하지 못해 예시 정보를 표시하고 있습니다. 실제 일정·고사장·준비물은 학교 공식 공지를 확인해 주세요.': ['Could not reach the server, so sample information is shown. Check the official school notices for the real schedule, rooms and items.', '无法连接服务器，正在显示示例信息。实际日程·考场·携带物品请以学校官方公告为准。', 'サーバーに接続できないため、サンプル情報を表示しています。実際の日程・試験室・持ち物は学校の公式のお知らせをご確認ください。'],
  '안내를 불러오고 있습니다.': ['Loading…', '正在加载…', '読み込み中です。'],
  '눌러서 펼쳐 보세요.': ['Tap to expand.', '点击展开。', 'タップして開いてください。'],
  '원문 보기 · 외부 브라우저': ['View original · opens browser', '查看原文 · 外部浏览器', '原文を見る・外部ブラウザ'],
  '등록된 공식 원문 링크가 없습니다.': ['No official source link yet.', '暂无官方原文链接。', '公式の原文リンクはありません。'],
  '장소가 공개되면 길찾기를 이용할 수 있습니다.': ['Directions will be available once the place is announced.', '地点公布后即可使用导航。', '場所が公開されると道案内を利用できます。'],

  // 논술
  '시험 날짜': ['Exam date', '考试日期', '試験日'],
  '시험 목록': ['Exams', '考试列表', '試験一覧'],
  '시험 시간': ['Exam time', '考试时间', '試験時間'],
  '입실 마감': ['Check-in deadline', '入场截止', '入室締切'],
  '가장 이른 입실 마감': ['Earliest check-in deadline', '最早入场截止', '最も早い入室締切'],
  '이날 시험': ['Exams this day', '当天考试', 'この日の試験'],
  '지난 시험': ['Past exams', '已结束的考试', '終了した試験'],
  '시험·고사장 검색': ['Search exams and rooms', '搜索考试·考场', '試験・試験室を検索'],
  '계열·건물·호실을 입력해 주세요': ['Track, building or room', '请输入专业·楼栋·教室', '系列・建物・教室を入力してください'],
  '입실 동선 체크리스트': ['Check-in checklist', '入场路线检查清单', '入室動線チェックリスト'],
  '준비물·유의사항': ['What to bring · notes', '携带物品·注意事项', '持ち物・注意事項'],
  '준비물 안내가 아직 없습니다.': ['No list of items yet.', '暂无携带物品说明。', '持ち物の案内はまだありません。'],
  '←  시험 목록으로': ['←  Back to exams', '←  返回考试列表', '←  試験一覧へ'],

  // 축제
  '타임테이블': ['Timetable', '时间表', 'タイムテーブル'],
  '입장·동선': ['Entry & routes', '入场·动线', '入場・動線'],
  '이용안내': ['Info', '使用指南', '利用案内'],
  '축제 안내 보기': ['Festival guide', '庆典指南', '学園祭案内'],
  '축제 일차': ['Festival day', '庆典日', '学園祭の日程'],
  '메인 무대': ['Main stage', '主舞台', 'メインステージ'],
  '메인 무대 시작': ['Main stage starts', '主舞台开始', 'メインステージ開始'],
  '메인 무대 타임테이블': ['Main stage timetable', '主舞台时间表', 'メインステージのタイムテーブル'],
  '부스·주점·편의': ['Booths · pubs · amenities', '摊位·酒摊·便利设施', 'ブース・酒場・便利施設'],
  '운영 시간': ['Hours', '营业时间', '営業時間'],
  '팔찌 수령 운영 시간': ['Wristband pickup hours', '手环领取时间', 'リストバンド受け取り時間'],
  '부터': ['from', '起', 'から'],
  '지금 공연 중': ['Now playing', '正在演出', '公演中'],
  '이 날짜의 공연 정보가 아직 공개되지 않았습니다.': ['No performances announced for this day yet.', '该日期的演出信息尚未公布。', 'この日の公演情報はまだ公開されていません。'],
  '공개된 축제 정보가 없습니다.': ['No festival information yet.', '暂无已公布的庆典信息。', '公開された学園祭情報はありません。'],
  '관람 구역': ['Viewing zones', '观看区域', '観覧エリア'],
  '구역마다 들어가는 게이트가 다릅니다.': ['Each zone has its own gates.', '每个区域的入口不同。', 'エリアごとに入場ゲートが異なります。'],
  '게이트 찾아가기': ['Find your gate', '前往入口', 'ゲートへ行く'],
  '관람 구역과 인근 건물을 확인해 주세요.': ['Check your zone and the nearby building.', '请确认观看区域和附近建筑。', '観覧エリアと近くの建物を確認してください。'],
  '대기·입퇴장 동선': ['Queues, entry & exit routes', '排队·入退场动线', '待機・入退場動線'],
  '색은 공식 안내도의 선 색입니다. 실제 줄 모양은 현장 안내를 따라 주세요.': ['Colours match the official map lines. Follow staff on site for the actual queue.', '颜色与官方指南的线条一致。实际排队请听从现场指引。', '色は公式案内図の線の色です。実際の列は現場の案内に従ってください。'],
  '비상 대피 안내': ['Emergency evacuation', '紧急疏散指南', '非常時の避難案内'],
  '입장 구역과 동선 안내가 아직 공개되지 않았습니다.': ['Entry zones and routes are not announced yet.', '入场区域和动线尚未公布。', '入場エリアと動線はまだ公開されていません。'],
  '부스 분류': ['Booth type', '摊位分类', 'ブースの種類'],
  '부스 구역': ['Booth area', '摊位区域', 'ブースエリア'],
  '축제 부스 검색': ['Search festival booths', '搜索庆典摊位', '学園祭ブースを検索'],
  '부스·주점 이름, 구역 검색': ['Booth, pub or area', '搜索摊位·酒摊名称或区域', 'ブース・酒場名、エリアで検索'],
  '배치도와 목록': ['Map & list', '布局图和列表', '配置図と一覧'],
  '블록을 누르면 부스 상세를 엽니다.': ['Tap a block to open the booth.', '点击区块查看摊位详情。', 'ブロックをタップするとブース詳細を開きます。'],
  '고른 부스만 지도에 진하게 표시합니다.': ['Only the matching booths are highlighted.', '仅突出显示所选摊位。', '選んだブースだけ地図で強調します。'],
  '스폰서·샘플링': ['Sponsors & samples', '赞助·试吃', 'スポンサー・サンプリング'],
  '참여 조건을 확인해 주세요.': ['Check how to take part.', '请确认参与条件。', '参加条件を確認してください。'],
  '참여 조건': ['How to take part', '参与条件', '参加条件'],
  '배치 위치 공지 전 부스': ['Booths without a location yet', '位置待公布的摊位', '配置場所が未発表のブース'],
  '운영일·위치가 공지되면 지도에 표시됩니다.': ['They appear on the map once the day and location are announced.', '公布营业日和位置后会显示在地图上。', '営業日・場所が発表されると地図に表示されます。'],
  '이날은 운영하지 않습니다.': ['Closed this day.', '当天不营业。', 'この日は営業しません。'],
  '지도에 등록된 부스 위치가 없습니다.': ['No booth locations on the map yet.', '地图上暂无摊位位置。', '地図に登録されたブースの位置はありません。'],
  '← 부스 목록으로': ['← Back to booths', '← 返回摊位列表', '← ブース一覧へ'],
  '부스 위치': ['Booth location', '摊位位置', 'ブースの場所'],
  '부스 소개가 아직 공개되지 않았습니다.': ['No booth description yet.', '摊位介绍尚未公布。', 'ブース紹介はまだ公開されていません。'],
  '운영일': ['Open on', '营业日', '営業日'],
  '대기 안내': ['Queue info', '排队指南', '待機案内'],
  '팔찌 수령': ['Wristband pickup', '领取手环', 'リストバンド受け取り'],
  '무대 입장 전에 받아 두세요.': ['Pick it up before entering the stage area.', '请在进入舞台区前领取。', 'ステージ入場前に受け取ってください。'],
  '수령 위치': ['Pickup location', '领取地点', '受け取り場所'],
  '수령 방법': ['How to pick up', '领取方法', '受け取り方法'],
  '부정 수령 주의': ['No unauthorised pickup', '禁止冒领', '不正受け取りに注意'],
  '팔찌 부스의 지도 위치가 아직 등록되지 않았습니다.': ['The wristband booth is not on the map yet.', '手环摊位尚未在地图上登记。', 'リストバンドブースの地図上の位置はまだ登録されていません。'],
  '굿즈 현장 판매': ['Merch on site', '现场周边销售', 'グッズ現地販売'],
  '판매 부스': ['Sales booth', '销售摊位', '販売ブース'],
  '굿즈 부스 위치 보기': ['Show merch booth', '查看周边摊位位置', 'グッズブースの場所を見る'],
  '결제·환불 유의사항': ['Payment & refunds', '付款·退款须知', '支払い・返金の注意事項'],
  '노천극장 이용 안내': ['Open-air theatre guide', '露天剧场使用指南', '野外劇場の利用案内'],
  '반입 금지 물품': ['Prohibited items', '禁止携带物品', '持ち込み禁止物'],
  '노천극장 유의사항': ['Open-air theatre rules', '露天剧场注意事项', '野外劇場の注意事項'],
  '안전사고·비상 대피 요령': ['Safety & evacuation', '安全事故·紧急疏散要领', '安全事故・非常時の避難方法'],
  '분실물·미수령 안내': ['Lost & found', '失物·未领取指南', '落とし物・未受け取り案内'],
  '축제 소개': ['About the festival', '庆典介绍', '学園祭の紹介'],
  '교통 안내': ['Transport notice', '交通指南', '交通案内'],
  '받을 수 있는 것': ['What you get', '可领取的物品', 'もらえるもの'],
  '동선 안내': ['Route guide', '动线指南', '動線案内'],

  // 학교행사
  '학교행사 검색': ['Search events', '搜索校园活动', '学内イベントを検索'],
  '행사·장소·주최를 입력해 주세요': ['Event, place or host', '请输入活动·地点·主办方', 'イベント・場所・主催を入力してください'],
  '← 행사 목록으로': ['← Back to events', '← 返回活动列表', '← イベント一覧へ'],

  // 내정보
  '현재 기본 이동 방식': ['Default travel mode', '当前默认出行方式', '現在の基本移動方法'],
  '즐겨찾기': ['Favorites', '收藏', 'お気に入り'],
  '위치 권한': ['Location permission', '位置权限', '位置情報の権限'],
  '기본 이동 방식': ['Default travel mode', '默认出行方式', '基本の移動方法'],
  '길찾기 결과가 이 방식으로 먼저 계산됩니다.': ['Directions are calculated this way first.', '导航结果将优先按此方式计算。', '道案内はまずこの方法で計算されます。'],
  '일반 보행': ['Walking', '普通步行', '通常の徒歩'],
  '계단 회피': ['Avoid stairs', '避开楼梯', '階段を避ける'],
  '휠체어 보행': ['Wheelchair', '轮椅通行', '車いす'],
  '예상 이동 시간이 짧은 길을 찾습니다. 계단이 포함될 수 있습니다.': ['Finds the quickest route. It may include stairs.', '查找预计时间最短的路线，可能包含楼梯。', '所要時間の短い道を探します。階段を含む場合があります。'],
  '계단 없는 길을 먼저 찾습니다. 찾지 못하면 계단을 줄인 길을 안내할 수 있습니다.': ['Looks for step-free routes first, or the route with the fewest stairs.', '优先查找无楼梯路线；找不到时提供楼梯较少的路线。', '階段のない道を優先して探します。見つからない場合は階段の少ない道を案内します。'],
  '지도에 표시된 계단과 단차를 피하고 경사를 고려합니다. 현장 여건을 확인해 주세요.': ['Avoids mapped stairs and steps and considers slopes. Please check conditions on site.', '避开地图上的楼梯和台阶并考虑坡度。请确认现场情况。', '地図上の階段や段差を避け、勾配を考慮します。現地の状況を確認してください。'],
  '화면': ['Display', '显示', '画面'],
  '다크 모드': ['Dark mode', '深色模式', 'ダークモード'],
  '언어': ['Language', '语言', '言語'],
  '접근성': ['Accessibility', '无障碍', 'アクセシビリティ'],
  '큰 글씨': ['Large text', '大字体', '大きな文字'],
  '고대비': ['High contrast', '高对比度', 'ハイコントラスト'],
  '동작 줄이기': ['Reduce motion', '减少动态效果', '動きを減らす'],
  '아직 담은 항목이 없습니다. 지도 장소나 부스·행사 상세에서 즐겨찾기를 추가해 주세요.': ['Nothing saved yet. Add favorites from a place, booth or event.', '暂无收藏。请在地点或摊位·活动详情中添加收藏。', 'まだ何もありません。場所やブース・イベントの詳細からお気に入りに追加してください。'],
  '선택한 분류에 담은 즐겨찾기가 없습니다.': ['No favorites in this category.', '所选分类中没有收藏。', 'この分類のお気に入りはありません。'],
  '즐겨찾기를 해제했습니다.': ['Removed from favorites.', '已取消收藏。', 'お気に入りを解除しました。'],
  '실행 취소': ['Undo', '撤销', '元に戻す'],
  '권한 다시 확인': ['Check again', '重新检查权限', '権限を再確認'],
  '기기 앱 설정 열기': ['Open app settings', '打开应用设置', 'アプリ設定を開く'],
  '위치 권한 없이도 출발지와 도착지를 직접 선택할 수 있습니다.': ['You can pick start and destination by hand without location permission.', '即使没有位置权限，也可以手动选择出发地和目的地。', '位置情報の権限がなくても出発地と目的地を直接選べます。'],
  '앱 정보': ['About', '应用信息', 'アプリ情報'],
  '캠퍼스 보행·실내 지도 데이터는 CAMPO 팀이 구축하고 관리합니다.': ['Campus walking and indoor map data is built and maintained by the CAMPO team.', '校园步行及室内地图数据由 CAMPO 团队建立和维护。', 'キャンパスの歩行・屋内地図データは CAMPO チームが構築・管理しています。'],
  '거절됨': ['Denied', '已拒绝', '拒否'],
  '허용됨': ['Allowed', '已允许', '許可'],
  '확인 중': ['Checking', '检查中', '確認中'],
  '확인 불가': ['Unknown', '无法确认', '確認不可'],
  '한양대학교 서울캠퍼스 보행 길안내 앱': ['Walking directions for Hanyang University Seoul Campus', '汉阳大学首尔校区步行导航应用', '漢陽大学ソウルキャンパス徒歩案内アプリ'],
  '개인정보 처리방침': ['Privacy policy', '隐私政策', 'プライバシーポリシー'],
  '이용약관': ['Terms of use', '使用条款', '利用規約'],
  '문의처': ['Contact', '联系我们', 'お問い合わせ'],
  '지도 출처': ['Map sources', '地图来源', '地図の出典'],
  '오픈소스 라이브러리': ['Open-source libraries', '开源库', 'オープンソースライブラリ'],
  '라이선스 전문 보기': ['Show license texts', '查看许可证全文', 'ライセンス全文を見る'],
  '라이선스 전문 접기': ['Hide license texts', '收起许可证全文', 'ライセンス全文を閉じる'],
  '어두운 바탕에 밝은 글자로 바꿉니다. 고대비를 켜면 고대비가 먼저 적용됩니다.': ['Light text on a dark background. High contrast takes priority when on.', '改为深色背景浅色文字。开启高对比度时优先使用高对比度。', '暗い背景に明るい文字で表示します。ハイコントラストがオンの場合はそちらが優先されます。'],

  // 지도
  '건물 이름, 동 번호, 강의실 검색': ['Building, number or room', '搜索楼名、楼号、教室', '建物名・棟番号・教室で検索'],
  '가장 가까운 화장실': ['Nearest restroom', '最近的洗手间', '最寄りのトイレ'],
  '주변 시설': ['Nearby', '周边设施', '周辺施設'],
  '내 위치로 이동': ['My location', '移动到我的位置', '現在地へ移動'],
  '위치 안내 시작': ['Start guidance', '开始位置导航', '位置案内を開始'],
  '위치 안내 종료': ['End guidance', '结束位置导航', '位置案内を終了'],
  '출발지로': ['Set as start', '设为出发地', '出発地に'],
  '도착지로': ['Set as destination', '设为目的地', '目的地に'],
  '지도에서 선택': ['Pick on map', '在地图上选择', '地図で選択'],
  '이 위치로 설정': ['Use this spot', '设为此位置', 'この位置に設定'],
  '오프라인 지도 사용 중': ['Using offline map', '正在使用离线地图', 'オフライン地図を使用中'],
  '단계별 안내': ['Step by step', '分步指引', 'ステップごとの案内'],
  '층 이동': ['Change floor', '楼层移动', '階の移動'],
  '이동 거리': ['Distance', '移动距离', '移動距離'],
  '걸린 시간': ['Time taken', '用时', '所要時間'],
  '오르막': ['Uphill', '上坡', '上り坂'],
  '즐겨찾기 장소': ['Favorite places', '收藏地点', 'お気に入りの場所'],
  '장소 검색': ['Search', '搜索地点', '場所を検索'],
};

const INDEX: Record<Exclude<Lang, 'ko'>, number> = { en: 0, zh: 1, ja: 2 };
const WEEKDAYS: Record<string, Row> = {
  월: ['Mon', '周一', '月'], 화: ['Tue', '周二', '火'], 수: ['Wed', '周三', '水'], 목: ['Thu', '周四', '木'],
  금: ['Fri', '周五', '金'], 토: ['Sat', '周六', '土'], 일: ['Sun', '周日', '日'],
};
/** 숫자가 들어간 문구(곳·팀·개·건 등). 앞에서부터 처음 맞는 것 하나만 쓴다. */
const PATTERNS: readonly [RegExp, (lang: Exclude<Lang, 'ko'>, m: RegExpMatchArray) => string][] = [
  [/^(\d+)곳$/, (l, m) => [`${m[1]} places`, `${m[1]}处`, `${m[1]}か所`][INDEX[l]]!],
  [/^(\d+)팀$/, (l, m) => [`${m[1]} acts`, `${m[1]}组`, `${m[1]}組`][INDEX[l]]!],
  [/^(\d+)건$/, (l, m) => [`${m[1]}`, `${m[1]}条`, `${m[1]}件`][INDEX[l]]!],
  [/^(\d+)개$/, (l, m) => [`${m[1]}`, `${m[1]}个`, `${m[1]}個`][INDEX[l]]!],
  [/^전체 (\d+)개$/, (l, m) => [`All ${m[1]}`, `全部 ${m[1]}个`, `全${m[1]}件`][INDEX[l]]!],
  [/^(.+) \((\d+)\)$/, (l, m) => `${tr(m[1]!, l)} (${m[2]})`],
  [/^(.+) (\d+)$/, (l, m) => (STRINGS[m[1]!] ? `${tr(m[1]!, l)} ${m[2]}` : m[0])],
];
/** 문구 일부만 바꾼다(요일·캠퍼스 이름). 위 표와 패턴에 없을 때만 적용된다. */
const FRAGMENTS: readonly [RegExp, (lang: Exclude<Lang, 'ko'>, m: string) => string][] = [
  [/한양대학교 서울캠퍼스/g, (l) => ['Hanyang Univ. Seoul Campus', '汉阳大学首尔校区', '漢陽大学ソウルキャンパス'][INDEX[l]]!],
  [/\((월|화|수|목|금|토|일)\)/g, (l, m) => `(${WEEKDAYS[m.slice(1, 2)]![INDEX[l]]})`],
];

let current: Lang = 'ko';
/** 앱 전체 언어. App 루트가 설정 값으로 바꾼다(테마 모드와 같은 방식 — 바뀌면 화면 트리를 다시 그린다). */
export function setLanguage(lang: Lang): void { current = lang; }
export function getLanguage(): Lang { return current; }
export const LANGS: readonly Lang[] = ['ko', 'en', 'zh', 'ja'];
/** 언어 선택 칩에 보이는 이름(각 언어로 쓴다). */
export const LANG_NAMES: Record<Lang, string> = { ko: '한국어', en: 'English', zh: '中文', ja: '日本語' };

/** 한국어 화면 문구 → 지금 언어. 번역이 없으면 원문 그대로 돌려준다. */
export function tr(text: string, lang: Lang = current): string {
  if (lang === 'ko' || !text) return text;
  const row = STRINGS[text];
  if (row) return row[INDEX[lang]]!;
  for (const [pattern, make] of PATTERNS) {
    const m = text.match(pattern);
    if (m) { const out = make(lang, m); if (out !== text) return out; }
  }
  let out = text;
  for (const [pattern, make] of FRAGMENTS) out = out.replace(pattern, (m) => make(lang, m));
  return out;
}
/** ReactNode 자식이 문자열 하나일 때만 번역한다(그 밖에는 그대로). */
export function trNode<T>(node: T): T | string { return typeof node === 'string' ? tr(node) : node; }
