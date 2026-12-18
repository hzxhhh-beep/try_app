package cn.yanzhou.reader;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;

final class Network {
    static URI check(String url,boolean api) throws Exception {
        URI u=new URI(url);
        String host=u.getHost(),path=u.getPath();
        if(!"https".equals(u.getScheme())||host==null||u.getUserInfo()!=null||u.getPort()!=-1)
            throw new IOException();
        boolean allowed=api?
            ((host.equals("api.openalex.org")||host.equals("api.crossref.org"))&&path.equals("/works"))||
            (host.equals("api.openalex.org")&&(path.equals("/sources")||path.startsWith("/works/https://doi.org/10.")))||
            (host.equals("api.crossref.org")&&(path.matches("/journals(/[0-9]{4}-[0-9]{3}[0-9X])?")||path.startsWith("/works/10.")))||
            (host.equals("www.sciencedaily.com")&&path.startsWith("/rss/"))||
            (host.equals("openaccess.thecvf.com")&&path.startsWith("/content/")&&path.endsWith(".html"))||
            (host.equals("proceedings.mlr.press")&&path.startsWith("/v267/")&&path.endsWith(".html"))||
            (host.equals("api.github.com")&&path.equals("/search/repositories")):
            host.equals("doi.org")||host.equals("openalex.org")||host.equals("www.sciencedaily.com")||
            host.equals("openaccess.thecvf.com")||host.equals("proceedings.mlr.press")||host.equals("github.com");
        if(!allowed)throw new IOException();
        return u;
    }
    static String get(String url,int timeout) throws Exception {
        HttpsURLConnection con=(HttpsURLConnection)check(url,true).toURL().openConnection();
        try {
            con.setInstanceFollowRedirects(false);
            con.setConnectTimeout(timeout);
            con.setReadTimeout(timeout);
            con.setUseCaches(false);
            con.setRequestProperty("User-Agent","YanzhouReader/1.3");
            if(con.getResponseCode()!=200) throw new IOException();
            try(InputStream stream=con.getInputStream()) {return read(stream);}
        } finally {con.disconnect();}
    }
    static String asset(android.content.Context c,String name) throws IOException {
        try(InputStream in=c.getAssets().open(name)) {return read(in);}
    }
    static String read(InputStream in) throws IOException {
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        byte[] buf=new byte[8192];
        for(int n;(n=in.read(buf))!=-1;) {
            if(out.size()+n>2000000)throw new IOException();
            out.write(buf,0,n);
        }
        return new String(out.toByteArray(),StandardCharsets.UTF_8);
    }
}
